import { sql } from 'drizzle-orm';

export type Fonte = { id: string; titulo: string; texto: string };

// Uma linha por fonte. As agregações independentes evitam multiplicar parcelas
// quando uma nota possui vários produtos e classificações.
export function consultaFontes(org: string) {
  return sql`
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
         FROM parcela_contas pc WHERE pc.movimento_id = m.id)) AS texto
    FROM movimento_contas m
    LEFT JOIN pessoas p ON p.id = m.pessoa_id AND p.organization_id = m.organization_id
    LEFT JOIN pessoas f ON f.id = m.faturado_id AND f.organization_id = m.organization_id
    WHERE m.organization_id = ${org}
    UNION ALL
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
      FROM movimento_contas WHERE organization_id = ${org} AND status = 'ATIVO' GROUP BY tipo
    ORDER BY id
  `;
}
