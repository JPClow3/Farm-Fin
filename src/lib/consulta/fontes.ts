import { sql } from 'drizzle-orm';
import type { Periodo } from './periodo';

export type Fonte = { id: string; titulo: string; texto: string };

// Uma linha por fonte. As agregações independentes evitam multiplicar parcelas
// quando uma nota possui vários produtos e classificações.
export function consultaFontes(org: string, periodo?: Periodo) {
  if (periodo?.data === 'pagamento') return consultaPagamentos(org, periodo);

  const porVencimento = periodo?.data === 'vencimento';
  const parcelasNoMes = porVencimento
    ? sql`AND pc.status = 'ATIVO' AND pc.data_vencimento >= ${periodo.inicio}::date
          AND pc.data_vencimento < ${periodo.fim}::date`
    : sql``;
  const filtroEmissao =
    periodo?.data === 'emissao'
      ? sql`AND m.status = 'ATIVO' AND nullif(btrim(m.numero_nota_fiscal), '') IS NOT NULL
          AND m.data_emissao >= ${periodo.inicio}::date AND m.data_emissao < ${periodo.fim}::date`
      : sql``;

  return sql`
    WITH movimentos AS (
    SELECT 'M' || m.id AS id,
      concat_ws(' · ', CASE m.tipo WHEN 'APAGAR' THEN 'Conta a pagar' ELSE 'Conta a receber' END,
        COALESCE('NF ' || m.numero_nota_fiscal, 'Movimento ' || m.id)) AS titulo,
      concat_ws('. ', m.descricao, 'Emissão ' || m.data_emissao, 'Valor total R$ ' || m.valor_total,
        'Pessoa ' || p.razao_social, 'Faturado ' || f.razao_social, 'Status ' || m.status,
        (SELECT 'Produtos ' || string_agg(pr.descricao, ', ' ORDER BY pr.id)
         FROM movimento_produto mp JOIN produtos pr ON pr.id = mp.produto_id
         WHERE mp.movimento_id = m.id AND pr.organization_id = m.organization_id),
        (SELECT 'Classificação ' || string_agg(c.descricao, ', ' ORDER BY c.id)
         FROM movimento_classificacao mc JOIN classificacao c ON c.id = mc.classificacao_id
         WHERE mc.movimento_id = m.id AND c.organization_id = m.organization_id),
        (SELECT 'Parcelas ' || string_agg(concat_ws(' ', pc.identificacao, 'vence em', pc.data_vencimento,
            'no valor de R$', pc.valor_parcela, pc.status), ', ' ORDER BY pc.numero_parcela, pc.id)
         FROM parcela_contas pc WHERE pc.movimento_id = m.id ${parcelasNoMes})) AS texto,
      m.tipo, m.valor_total
    FROM movimento_contas m
    LEFT JOIN pessoas p ON p.id = m.pessoa_id AND p.organization_id = m.organization_id
    LEFT JOIN pessoas f ON f.id = m.faturado_id AND f.organization_id = m.organization_id
    WHERE m.organization_id = ${org} ${filtroEmissao}
      ${
        porVencimento
          ? sql`AND m.status = 'ATIVO' AND EXISTS (
        SELECT 1 FROM parcela_contas pc WHERE pc.movimento_id = m.id ${parcelasNoMes}
      )`
          : sql``
      }
    )
    SELECT id, titulo, texto FROM movimentos
    ${
      !periodo
        ? sql`UNION ALL
    SELECT 'P' || id, 'Pessoa · ' || razao_social, concat_ws('. ', tipo, fantasia, status)
      FROM pessoas WHERE organization_id = ${org}
    UNION ALL
    SELECT 'I' || id, 'Produto · ' || descricao, 'Status ' || status
      FROM produtos WHERE organization_id = ${org}
    UNION ALL
    SELECT 'C' || id, 'Classificação · ' || descricao, concat_ws('. ', tipo, status)
      FROM classificacao WHERE organization_id = ${org}
    UNION ALL
    SELECT 'T-' || tipo, 'Total de contas ' || CASE tipo WHEN 'APAGAR' THEN 'a pagar' ELSE 'a receber' END,
      'Todos os movimentos ativos, sem filtro de período. Quantidade ' || count(*) || '. Valor total R$ ' || sum(valor_total)
      FROM movimento_contas WHERE organization_id = ${org} AND status = 'ATIVO' GROUP BY tipo`
        : porVencimento
          ? sql`UNION ALL
    SELECT 'A-' || p.id,
      concat_ws(' · ', 'Contas a pagar do Financeiro',
        CASE WHEN p.document_type = 'Nota Fiscal' THEN 'NF ' || p.document_number
          ELSE concat_ws(' ', p.document_type, p.document_number) END),
      concat_ws('. ', p.description, 'Fornecedor ' || coalesce(p.supplier_name, s.name),
        'Vencimento ' || p.due_date, 'Valor da conta R$ ' || round(p.amount::numeric, 2),
        'Status ' || p.status, 'Parcela ' || p.installments)
    FROM payables p
    LEFT JOIN suppliers s ON s.id = p.supplier_id AND s.organization_id = p.organization_id
    WHERE p.organization_id = ${org} AND p.due_date >= ${periodo.inicio} AND p.due_date < ${periodo.fim}`
          : sql`UNION ALL
    SELECT 'T-MES-' || tipos.tipo,
      'Notas fiscais ativas emitidas · ' || tipos.rotulo,
      'Mês de emissão ' || ${periodo.inicio.slice(0, 7)}::text || '. Organização inteira. Quantidade '
      || count(m.id) || '. Valor total das notas R$ ' || coalesce(sum(m.valor_total), 0)
    FROM (VALUES ('APAGAR', 'Contas a pagar'), ('ARECEBER', 'Contas a receber')) AS tipos(tipo, rotulo)
    LEFT JOIN movimentos m ON m.tipo = tipos.tipo GROUP BY tipos.tipo, tipos.rotulo`
    }
    ORDER BY id
  `;
}

export function pagamentosRegistrados(org: string, { inicio, fim, data }: Periodo) {
  const porEmissao = data === 'emissao';
  const filtroEmissao = porEmissao
    ? sql`AND p.document_type = 'Nota Fiscal' AND EXISTS (
        SELECT 1 FROM movimento_contas m
        JOIN pessoas f ON f.id = m.pessoa_id AND f.organization_id = m.organization_id
        WHERE m.organization_id = p.organization_id AND m.tipo = 'APAGAR' AND m.status = 'ATIVO'
          AND m.data_emissao >= ${inicio}::date AND m.data_emissao < ${fim}::date
          AND nullif(btrim(m.numero_nota_fiscal), '') IS NOT NULL
          AND ltrim(replace(btrim(m.numero_nota_fiscal), '.', ''), '0') = ltrim(replace(btrim(p.document_number), '.', ''), '0')
          AND lower(btrim(f.razao_social)) = lower(btrim(coalesce(p.supplier_name, s.name)))
      )`
    : sql``;
  const filtroBaixa = porEmissao
    ? sql``
    : sql`AND b.payment_date >= ${inicio}::date AND b.payment_date < ${fim}::date`;
  const filtroConta = porEmissao
    ? sql`AND c.payment_date IS NOT NULL`
    : sql`AND c.payment_date >= ${inicio} AND c.payment_date < ${fim}`;
  // A baixa gravada tem prioridade. Contas antigas podem ter somente a data e
  // o valor pago no próprio cadastro, sem lançamento na tabela de pagamentos.
  return sql`
    WITH contas AS (
      SELECT p.*, coalesce(p.supplier_name, s.name) AS fornecedor
      FROM payables p
      LEFT JOIN suppliers s ON s.id = p.supplier_id AND s.organization_id = p.organization_id
      WHERE p.organization_id = ${org} ${filtroEmissao}
    ), baixas AS (
      SELECT pp.id, coalesce(pp.payable_id, pi.payable_id) AS conta_id,
        pp.payment_date, pp.amount_paid, pp.notes
      FROM payable_payments pp
      LEFT JOIN payable_installments pi ON pi.id = pp.payable_installment_id
      JOIN contas c ON c.id = coalesce(pp.payable_id, pi.payable_id)
      WHERE pp.payment_date IS NOT NULL
    ), pagamentos AS (
      SELECT 'PG-' || b.id AS id, c.description, c.fornecedor, c.document_type, c.document_number,
        b.payment_date::text AS data, b.amount_paid AS valor
      FROM baixas b JOIN contas c ON c.id = b.conta_id
      WHERE b.notes IS DISTINCT FROM 'Compensação Barter por entrega física de grãos' ${filtroBaixa}
      UNION ALL
      SELECT 'PG-A-' || c.id, c.description, c.fornecedor, c.document_type, c.document_number,
        c.payment_date, round(c.paid_amount::numeric, 2)
      FROM contas c
      WHERE c.status IN ('pago', 'parcial') AND c.paid_amount IS NOT NULL ${filtroConta}
        AND c.barter_status IS DISTINCT FROM 'liquidado'
        AND NOT EXISTS (SELECT 1 FROM baixas b WHERE b.conta_id = c.id)
    )`;
}

function consultaPagamentos(org: string, periodo: Periodo) {
  return sql`
    ${pagamentosRegistrados(org, periodo)}
    SELECT id, concat_ws(' · ', 'Pagamento registrado',
        CASE WHEN document_type = 'Nota Fiscal' THEN 'NF ' || document_number
          ELSE concat_ws(' ', document_type, document_number) END) AS titulo,
      concat_ws('. ', description, 'Fornecedor ' || fornecedor, 'Data de pagamento ' || data,
        'Valor pago R$ ' || valor) AS texto
    FROM pagamentos
    UNION ALL
    SELECT 'T-MES-PAGAMENTOS', 'Total de pagamentos registrados',
      'Mês de pagamento ' || ${periodo.inicio.slice(0, 7)}::text || '. Organização inteira. Quantidade '
      || count(*) || '. Valor pago R$ ' || coalesce(sum(valor), 0)
    FROM pagamentos
    ORDER BY id
  `;
}
