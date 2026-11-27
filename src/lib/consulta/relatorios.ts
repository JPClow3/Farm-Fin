import { sql, type SQL } from 'drizzle-orm';
import { formatBRL, formatDate } from '@/lib/format';
import { pagamentosRegistrados, type Fonte } from './fontes';
import { mesDaConsulta, type Periodo } from './periodo';

type Linha = Fonte & {
  quantidade: string;
  total: string;
  maior: string;
  responsavel: string | null;
};

type Relatorio = {
  consulta: SQL;
  financeiro?: boolean;
  ordenar?: boolean;
  resumir?: (linha: Linha) => string;
};

function pagamentosPorEmissao(org: string, mes: Omit<Periodo, 'data'>): Relatorio {
  return {
    financeiro: true,
    consulta: sql`
      ${pagamentosRegistrados(org, { ...mes, data: 'emissao' })},
      por_fornecedor AS (
        SELECT fornecedor, sum(valor) AS total
        FROM pagamentos GROUP BY fornecedor
      )
      SELECT 'T-NF-PAGAS' AS id, 'Pagamentos de notas pelo mês de emissão' AS titulo,
        count(*) AS quantidade, coalesce(sum(valor), 0) AS total,
        (SELECT max(total) FROM por_fornecedor) AS maior,
        (SELECT string_agg(coalesce(fornecedor, 'Fornecedor sem nome'), ' e ' ORDER BY fornecedor)
         FROM por_fornecedor WHERE total = (SELECT max(total) FROM por_fornecedor)) AS responsavel
      FROM pagamentos
    `,
    resumir: ({ quantidade, total, maior, responsavel }) =>
      Number(quantidade)
        ? `Total pago nas NFs emitidas no mês: **${formatBRL(Number(total))}**. Maior valor por fornecedor: **${responsavel}**, com **${formatBRL(Number(maior))}**.`
        : 'Nenhum pagamento registrado para notas fiscais emitidas no mês informado.',
  };
}

function parcelasDoFaturado(org: string, documento: string, inicio: string): Relatorio {
  return {
    financeiro: true,
    consulta: sql`
      WITH faturado AS (
        SELECT id, razao_social FROM pessoas
        WHERE organization_id = ${org} AND tipo = 'FATURADO'
          AND regexp_replace(documento, '[^0-9]', '', 'g') = ${documento}
      ), vinculos AS (
        SELECT pc.id, pc.valor_parcela, p.status
        FROM faturado f
        JOIN movimento_contas m ON m.faturado_id = f.id AND m.organization_id = ${org}
        JOIN pessoas fornecedor ON fornecedor.id = m.pessoa_id AND fornecedor.organization_id = m.organization_id
        JOIN parcela_contas pc ON pc.movimento_id = m.id
        JOIN payables p ON p.organization_id = m.organization_id AND p.due_date = pc.data_vencimento::text
          AND p.document_type = 'Nota Fiscal'
          AND ltrim(replace(btrim(p.document_number), '.', ''), '0') = ltrim(replace(btrim(m.numero_nota_fiscal), '.', ''), '0')
          AND lower(btrim(p.supplier_name)) = lower(btrim(fornecedor.razao_social))
        WHERE m.tipo = 'APAGAR' AND m.status = 'ATIVO' AND pc.status = 'ATIVO'
          AND pc.data_vencimento >= ${inicio}::date
      ), abertas AS (
        SELECT id, max(valor_parcela) AS valor
        FROM vinculos GROUP BY id
        HAVING bool_and(status IN ('pendente', 'vencido', 'parcial'))
      )
      SELECT 'T-PARCELAS-FATURADO' AS id, 'Parcelas em aberto do faturado' AS titulo,
        count(*) AS quantidade, coalesce(sum(valor), 0) AS total,
        (SELECT max(razao_social) FROM faturado) AS responsavel
      FROM abertas
    `,
    resumir: ({ quantidade, total, responsavel }) =>
      Number(quantidade)
        ? `**${responsavel}** tem ${quantidade} parcelas em aberto com vencimento a partir de ${formatDate(inicio)}, somando **${formatBRL(Number(total))}**.`
        : 'Não encontrei parcelas em aberto vinculadas ao faturado a partir da data informada.',
  };
}

function porClassificacao(org: string, classificacao: string, solo = false): Relatorio {
  const produtos = solo
    ? sql`AND lower(translate(pr.descricao, 'ÁÀÃÂÉÊÍÓÔÕÚÇáàãâéêíóôõúç', 'AAAAEEIOOOUCaaaaeeiooouc'))
           ~ 'corretiv|neutraliz|calcari|calagem|gesso agricola|condicionador de solo|acidez do solo'`
    : sql``;
  return {
    ordenar: solo,
    consulta: sql`
      WITH notas AS (
      SELECT 'M' || m.id AS id, 'NF ' || m.numero_nota_fiscal AS titulo, m.valor_total,
        concat_ws('. ', 'Classificação ' || ${classificacao}::text, 'Valor total da NF R$ ' || m.valor_total,
          'Fornecedor ' || f.razao_social, 'Produtos ' || itens.descricoes) AS texto,
        row_number() OVER (PARTITION BY itens.descricoes ORDER BY m.valor_total DESC, m.id) AS exemplo
      FROM movimento_contas m
      JOIN pessoas f ON f.id = m.pessoa_id AND f.organization_id = m.organization_id
      LEFT JOIN LATERAL (
        SELECT string_agg(pr.descricao, '; ' ORDER BY pr.id) AS descricoes
        FROM movimento_produto mp JOIN produtos pr ON pr.id = mp.produto_id
        WHERE mp.movimento_id = m.id AND pr.organization_id = m.organization_id ${produtos}
      ) itens ON true
      WHERE m.organization_id = ${org} AND m.tipo = 'APAGAR' AND m.status = 'ATIVO'
        AND nullif(btrim(m.numero_nota_fiscal), '') IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM movimento_classificacao mc JOIN classificacao c ON c.id = mc.classificacao_id
          WHERE mc.movimento_id = m.id AND c.organization_id = m.organization_id
            AND upper(btrim(c.descricao)) = ${classificacao} AND c.tipo = 'DESPESA'
        )
        ${solo ? sql`AND itens.descricoes IS NOT NULL` : sql``}
      )
      SELECT id, titulo, texto FROM notas
      ${solo ? sql`WHERE exemplo = 1` : sql``}
      ORDER BY valor_total DESC, id
      ${solo ? sql`` : sql`FETCH FIRST 1 ROW ONLY`}
    `,
  };
}

export function relatorioDaConsulta(pergunta: string, org: string): Relatorio | undefined {
  const texto = pergunta.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const mes = mesDaConsulta(pergunta);
  if (
    mes &&
    /\b(pag[oa]s?|pagamentos?|paguei|pagamos)\b/.test(texto) &&
    /\b(emissao|emitid[oa]s?)\b/.test(texto) &&
    /\b(nfs?|notas?)\b/.test(texto) &&
    /\b(maior|total|quanto|soma)\b/.test(texto)
  )
    return pagamentosPorEmissao(org, mes);

  const cpf = texto.match(/\b(\d{3}\.?\d{3}\.?\d{3}-?\d{2})\b/)?.[1].replace(/\D/g, '');
  if (
    mes &&
    cpf &&
    /\bfaturad[oa]\b/.test(texto) &&
    /\bparcelas?\b/.test(texto) &&
    /\ba partir\b/.test(texto)
  )
    return parcelasDoFaturado(org, cpf, mes.inicio);

  if (
    /\bmanutencao e operacao\b/.test(texto) &&
    /\b(solo|corretivos?|neutralizadores?|calcario)\b/.test(texto)
  )
    return porClassificacao(org, 'MANUTENÇÃO E OPERAÇÃO', true);
  if (
    /\binsumos agricolas\b/.test(texto) &&
    /\bmaior\b/.test(texto) &&
    /\b(nfs?|notas?)\b/.test(texto)
  )
    return porClassificacao(org, 'INSUMOS AGRÍCOLAS');
}

export async function fontesDoRelatorio(
  relatorio: Relatorio,
  executar: (consulta: SQL) => Promise<{ rows: Linha[] }>
): Promise<{ fontes: Fonte[]; resposta?: string }> {
  const { rows } = await executar(relatorio.consulta);
  if (!relatorio.resumir) return { fontes: rows };
  const [linha] = rows;
  const texto = relatorio.resumir(linha);
  return {
    fontes: [{ id: linha.id, titulo: linha.titulo, texto: texto.replaceAll('**', '') }],
    resposta: `${texto} [${linha.id}]`,
  };
}
