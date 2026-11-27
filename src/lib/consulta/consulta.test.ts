// @vitest-environment node
import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { readFile } from 'node:fs/promises';
import { consultaFontes, type Fonte } from './fontes';
import { buscaSimples, buscaSemantica, cosseno, dividirFontes } from './busca';
import { periodoDaConsulta } from './periodo';
import { DEFAULT_ORG_ID } from '@/db/seed';

const client = new PGlite();
const db = drizzle(client);
const outra = '10000000-0000-4000-8000-000000000002';
const orgSetembro = '10000000-0000-4000-8000-000000000003';
let fontes: Fonte[];
beforeAll(async () => {
  for (const arquivo of [
    'drizzle/0000_sloppy_outlaw_kid.sql',
    'drizzle/0001_regular_quicksilver.sql',
    'drizzle/0006_atividade_n2_contas.sql',
    'drizzle/0007_nf_product_catalog.sql',
    'docs/etapa-3/exemplo.sql',
  ]) {
    await client.exec(await readFile(arquivo, 'utf8'));
  }
  await client.query('insert into organizations values ($1,$2)', [outra, 'Outra']);
  await client.query(
    "insert into produtos(organization_id,descricao) values ($1,'Registro externo')",
    [outra]
  );
  await client.exec(
    "insert into movimento_produto select 1,id from produtos where descricao='Registro externo'"
  );
  await client.exec(`
    INSERT INTO organizations (id, name) VALUES ('${orgSetembro}', 'Setembro');
    WITH fornecedor AS (
      INSERT INTO pessoas (organization_id, tipo, razao_social)
      VALUES ('${orgSetembro}', 'FORNECEDOR', 'Fornecedor Setembro') RETURNING id
    ), notas AS (
      INSERT INTO movimento_contas
        (organization_id, tipo, numero_nota_fiscal, data_emissao, valor_total, pessoa_id, status)
      SELECT '${orgSetembro}', 'APAGAR', nf, emissao::date, valor, fornecedor.id, status
      FROM fornecedor CROSS JOIN (VALUES
        ('100', '2025-08-31', 40, 'ATIVO'), ('101', '2025-09-01', 100, 'ATIVO'),
        ('102', '2025-09-30', 150, 'ATIVO'), ('103', '2025-10-01', 180, 'ATIVO'),
        ('104', '2025-09-01', 999, 'INATIVO')
      ) AS dados(nf, emissao, valor, status) RETURNING id, numero_nota_fiscal
    )
    INSERT INTO parcela_contas (movimento_id, identificacao, data_vencimento, valor_parcela)
    SELECT id, 'ÚNICA', '2025-09-19', 40 FROM notas WHERE numero_nota_fiscal = '100';

    INSERT INTO farms (organization_id, name)
    SELECT id, 'Fazenda' FROM organizations WHERE id IN ('${orgSetembro}', '${outra}');
    INSERT INTO crop_seasons (organization_id, name)
    SELECT organization_id, 'Safra' FROM farms;
    INSERT INTO suppliers (organization_id, name)
    SELECT organization_id, 'Fornecedor' FROM farms;
    INSERT INTO bank_accounts (organization_id, bank_name)
    SELECT organization_id, 'Banco' FROM farms;

    INSERT INTO payables (organization_id, farm_id, crop_season_id, supplier_id,
      description, document_number, amount, due_date, status, paid_amount, payment_date, barter_status)
    SELECT f.organization_id, f.id, cs.id, s.id,
      descricao, nota, valor, vencimento, status, pago, pagamento, barter
    FROM farms f JOIN crop_seasons cs USING (organization_id) JOIN suppliers s USING (organization_id)
    CROSS JOIN (VALUES
      ('Baixa registrada', '201', 200, '2025-08-30', 'pago', 90, '2025-09-02', 'nenhum'),
      ('Baixa antiga', '202', 140, '2025-10-10', 'pago', 40, '2025-09-30', 'nenhum'),
      ('Vence em setembro', '203', 500, '2025-09-08', 'pendente', NULL, NULL, 'nenhum'),
      ('Pago em outubro', '204', 150, '2025-09-15', 'pago', 150, '2025-10-01', 'nenhum'),
      ('Compensação Barter', '205', 300, '2025-09-15', 'pago', 300, '2025-09-21', 'liquidado')
    ) AS dados(descricao, nota, valor, vencimento, status, pago, pagamento, barter);

    INSERT INTO payable_payments (payable_id, bank_account_id, payment_date, amount_paid)
    SELECT p.id, b.id, data::date, valor
    FROM payables p JOIN bank_accounts b USING (organization_id)
    CROSS JOIN (VALUES ('2025-08-31', 50), ('2025-09-02', 90), ('2025-09-03', 10)) AS dados(data, valor)
    WHERE p.document_number = '201';
  `);
  fontes = (await db.execute<Fonte>(consultaFontes(DEFAULT_ORG_ID))).rows;
}, 30000);
afterAll(() => client.close());

describe('fontes da etapa 2', () => {
  it('consulta o registro, as parcelas e os vínculos com o catálogo', () => {
    const fonte = fontes.find((f) => f.titulo.includes('45892'))!;
    for (const trecho of [
      '3250.00',
      '2026-12-12',
      '2027-01-12',
      '1625.00',
      'Posto Horizonte Rural',
      'Óleo diesel',
      'Abastecimento',
    ])
      expect(fonte.texto).toContain(trecho);
  });
  it('isola organizações inclusive em vínculos antigos inconsistentes', async () => {
    expect(JSON.stringify(fontes)).not.toContain('Registro externo');
    const result = await db.execute<Fonte>(consultaFontes(outra));
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].titulo).toContain('Registro externo');
  });
  it('calcula totais no banco sem duplicar os valores das parcelas', () => {
    expect(fontes.find((f) => f.id === 'T-APAGAR')?.texto).toContain(
      'Quantidade 2. Valor total R$ 4230.00'
    );
    expect(fontes.find((f) => f.id === 'T-ARECEBER')?.texto).toContain('6600.00');
  });
});

describe('consultas por mês', () => {
  async function fontesDaPergunta(pergunta: string) {
    const periodo = periodoDaConsulta(pergunta);
    expect(periodo).toBeDefined();
    return (await db.execute<Fonte>(consultaFontes(orgSetembro, periodo))).rows;
  }

  it('busca notas por emissão e inclui a contagem e o total do mês', async () => {
    const fontes = await fontesDaPergunta('Quais notas foram emitidas em setembro de 2025?');
    expect(fontes.filter((f) => f.id.startsWith('M')).map((f) => f.titulo)).toEqual([
      'Conta a pagar · NF 101',
      'Conta a pagar · NF 102',
    ]);
    expect(fontes.find((f) => f.id === 'T-MES-APAGAR')?.texto).toContain(
      'Quantidade 2. Valor total das notas R$ 250.00'
    );
  });

  it('recupera parcelas e contas a pagar pela data de vencimento', async () => {
    const fontes = await fontesDaPergunta('Quais contas venceram em 09/2025?');
    expect(fontes.map((f) => f.titulo)).toEqual(
      expect.arrayContaining(['Conta a pagar · NF 100', 'Contas a pagar do Financeiro · NF 203'])
    );
    expect(fontes.some((f) => f.titulo.endsWith('NF 201'))).toBe(false);
  });

  it('soma pagamentos no mês, sem contar duas vezes a baixa ou incluir outra organização', async () => {
    const fontes = await fontesDaPergunta('Qual foi o total pago em 2025-09?');
    expect(fontes.filter((f) => f.id.startsWith('PG-'))).toHaveLength(3);
    expect(fontes.find((f) => f.id === 'T-MES-PAGAMENTOS')?.texto).toContain(
      'Quantidade 3. Valor pago R$ 140.00'
    );
  });
});
describe('recuperação', () => {
  it('preserva as partes de um movimento extenso para busca e citação', () => {
    const texto = 'insumo '.repeat(1000).trimEnd();
    const partes = dividirFontes([{ id: 'M5', titulo: 'Conta a pagar · NF 300', texto }]);
    expect(partes.map((f) => f.texto).join(' ')).toBe(texto);
    expect(partes.every((f) => f.texto.length <= 1600)).toBe(true);
    expect(new Set(partes.map((f) => f.id)).size).toBe(partes.length);
  });
  it('prioriza a NF exata mesmo com zeros e pontuação', () => {
    expect(buscaSimples('Quais são as parcelas da NF 000.045.892?', fontes)[0].titulo).toContain(
      '45892'
    );
    expect(buscaSimples('OLEO', fontes).length).toBeGreaterThan(0);
    expect(buscaSimples('jabuticaba', fontes)).toEqual([]);
    expect(buscaSimples('Qual o valor da NF 888888?', fontes)).toEqual([]);
  });
  it('ordena pelo cosseno e só reutiliza vetores do mesmo conteúdo e organização', async () => {
    const embed = vi.fn(async (ts: string[]) =>
      ts.map((t) => (/trator|diesel/i.test(t) ? [2, 0] : [0, 1]))
    );
    const docs = [
      { id: 'X', titulo: 'A', texto: 'Diesel' },
      { id: 'Y', titulo: 'B', texto: 'Milho' },
    ];
    const busca = (org: string) => buscaSemantica('trator', docs, org, embed);
    expect(await busca('teste1')).toEqual([docs[0]]);
    expect(embed).toHaveBeenCalledTimes(2);
    await busca('teste1');
    expect(embed).toHaveBeenCalledTimes(3);
    docs[0].texto = 'Soja';
    expect(await busca('teste1')).toEqual([]);
    expect(embed).toHaveBeenCalledTimes(5);
    await busca('teste2');
    expect(embed).toHaveBeenCalledTimes(7);
    expect(cosseno([2, 2], [4, 4])).toBeCloseTo(1);
    expect(cosseno([0, 0], [2, 0])).toBe(0);
    expect(() => cosseno([1], [2, 0])).toThrow();
  });
});
