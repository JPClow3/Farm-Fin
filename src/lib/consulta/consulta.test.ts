// @vitest-environment node
import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { readFile } from 'node:fs/promises';
import { consultaFontes, type Fonte } from './fontes';
import { buscaSimples, buscaSemantica, cosseno, dividirFontes } from './busca';
import { DEFAULT_ORG_ID } from '@/db/seed';

const client = new PGlite();
const db = drizzle(client);
const outra = '10000000-0000-4000-8000-000000000002';
let fontes: Fonte[];
beforeAll(async () => {
  await client.exec('CREATE TABLE organizations (id uuid PRIMARY KEY, name text);');
  for (const arquivo of [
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
