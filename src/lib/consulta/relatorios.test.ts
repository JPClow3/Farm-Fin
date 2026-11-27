// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { fontesDoRelatorio, relatorioDaConsulta } from './relatorios';
import { DEFAULT_ORG_ID } from '@/db/seed';

const pg = new PGlite();
const db = drizzle(pg);

const perguntas = [
  'Qual foi o valor total pago em Notas Fiscais emitidas no mês de Setembro de 2025, e qual foi o fornecedor responsável pelo maior valor nesse período?',
  "Para o Faturado 'BELTRANO DE SOUZA' (CPF 111.111.111-11), qual é a soma total dos valores das parcelas que ainda vencerão a partir de Outubro de 2025?",
  "Existem Notas Fiscais classificadas como 'MANUTENÇÃO E OPERAÇÃO' cujos itens se assemelham a produtos usados para melhorar o solo, como corretivos ou neutralizadores?",
  "Qual é a despesa de 'INSUMOS AGRÍCOLAS' que tem o maior valor de Nota Fiscal total, e que tipo de pragas e doenças o item se destina a combater, de acordo com o nome do produto?",
];

beforeAll(async () => {
  for (const arquivo of [
    'drizzle/0000_sloppy_outlaw_kid.sql',
    'drizzle/0001_regular_quicksilver.sql',
    'drizzle/0006_atividade_n2_contas.sql',
    'drizzle/0007_nf_product_catalog.sql',
  ]) {
    await pg.exec(await readFile(arquivo, 'utf8'));
  }
  await pg.query(
    "INSERT INTO organizations (id, name) VALUES ($1, 'Grupo Agropecuário Santa Fé')",
    [DEFAULT_ORG_ID]
  );
  const carga = await readFile('scripts/seed-santa-fe-demonstracao.sql', 'utf8');
  await pg.exec(carga);
  await pg.exec(carga);
}, 30000);
afterAll(() => pg.close());

function consultar(pergunta: string) {
  const relatorio = relatorioDaConsulta(pergunta, DEFAULT_ORG_ID);
  expect(relatorio).toBeDefined();
  return fontesDoRelatorio(relatorio!, (sql) => db.execute(sql));
}

it('preenche os três anos e pode ser reaplicada sem duplicar notas', async () => {
  const { rows } = await pg.query(
    `
    SELECT extract(year from data_emissao)::int AS ano, count(*)::int AS notas
    FROM movimento_contas WHERE organization_id = $1 GROUP BY 1 ORDER BY 1
  `,
    [DEFAULT_ORG_ID]
  );
  expect(rows).toEqual([
    { ano: 2024, notas: 12 },
    { ano: 2025, notas: 15 },
    { ano: 2026, notas: 14 },
  ]);
});

it('calcula o total pago pelo mês de emissão e encontra o maior fornecedor', async () => {
  const { resposta } = await consultar(perguntas[0]);
  expect(resposta).toContain('143.500,00');
  expect(resposta).toContain('Agrodefesa Exemplo');
  expect(resposta).toContain('121.500,00');
});

it('soma somente as parcelas em aberto vinculadas ao CPF solicitado', async () => {
  const { resposta } = await consultar(perguntas[1]);
  expect(resposta).toContain('BELTRANO DE SOUZA');
  expect(resposta).toContain('4 parcelas');
  expect(resposta).toContain('20.950,00');
});

it('recupera corretivos e condicionadores dentro da classificação solicitada', async () => {
  const { fontes } = await consultar(perguntas[2]);
  expect(fontes.some(({ texto }) => texto.includes('Calcário dolomítico'))).toBe(true);
  expect(fontes.some(({ texto }) => texto.includes('Gesso agrícola'))).toBe(true);
  expect(fontes.every(({ texto }) => !texto.includes('Filtro hidráulico'))).toBe(true);
});

it('recupera a maior NF da classificação com o alvo informado no produto', async () => {
  const { fontes } = await consultar(perguntas[3]);
  expect(fontes).toHaveLength(1);
  expect(fontes[0]).toMatchObject({
    titulo: 'NF 9903261',
    texto: expect.stringMatching(/184500\.00.*lagartas e ferrugem-asiática/),
  });
});
