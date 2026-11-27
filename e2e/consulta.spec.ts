import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

test.beforeEach(async ({ page, baseURL }) => {
  if (!baseURL || !['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname))
    throw Error('Use um servidor local.');
  const session =
    process.env.FARMFIN_N3_LIVE === '1' && process.env.FARMFIN_N3_TEST_PASSWORD
      ? await page.request.post('/api/auth/sign-in/username', {
          data: {
            username: process.env.FARMFIN_N3_TEST_USER || 'consulta.n3',
            password: process.env.FARMFIN_N3_TEST_PASSWORD,
          },
          headers: { origin: baseURL },
        })
      : await page.request.post('/api/session/demo', { data: { role: 'Produtor' } });
  expect(session.ok()).toBeTruthy();
  await page.goto('/atividades/consulta');
});

test('consulta os dois modos, expande a fonte e trata uma falha no celular', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/consulta', (route) => {
    const { modo } = route.request().postDataJSON();
    return route.fulfill({
      json: {
        modo,
        modelo: 'modelo de teste',
        resposta: 'Duas parcelas [M1].',
        fontes: [{ id: 'M1', titulo: 'NF 45892', texto: 'Valor total R$ 3250.00' }],
      },
    });
  });
  for (const nome of ['Busca simples', 'Busca semântica']) {
    await page.getByRole('radio', { name: new RegExp(nome) }).check();
    await page.getByLabel('Sua pergunta').fill('Quantas parcelas tem a NF 45892?');
    await page.getByRole('button', { name: 'Consultar', exact: true }).click();
    await expect(page.getByText('Duas parcelas [M1].', { exact: true })).toBeVisible();
    await page.locator('summary').filter({ hasText: 'NF 45892' }).click();
    await expect(page.getByText('Valor total R$ 3250.00', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390
    );
  }
  await page.unroute('**/api/consulta');
  await page.route('**/api/consulta', (r) =>
    r.fulfill({ status: 503, json: { error: 'Serviço indisponível.' } })
  );
  await page.getByRole('button', { name: 'Consultar', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Serviço indisponível.' })).toBeVisible();
  await expect(page.getByText('Duas parcelas [M1].')).toHaveCount(0);
});

test('formata a resposta em Markdown no celular e preserva as citações', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/consulta', (route) =>
    route.fulfill({
      json: {
        modo: 'simples',
        modelo: 'modelo de teste',
        resposta: [
          'Foram registradas **duas parcelas** [M1].',
          '',
          '- **Adubo** [M1]',
          '- Diesel [M2]',
          '',
          '| Parcela | Valor |',
          '| --- | --- |',
          '| 1/2 | R$ 1.625,00 |',
          '',
          '<iframe src="/login"></iframe>',
          '',
          '![Imagem externa](/login)',
        ].join('\n'),
        fontes: [],
      },
    })
  );
  await page.getByLabel('Sua pergunta').fill('Quais são as parcelas?');
  await page.getByRole('button', { name: 'Consultar', exact: true }).click();
  const resposta = page.getByRole('region', { name: 'Resultado da consulta' });
  await expect(resposta.locator('strong').first()).toHaveText('duas parcelas');
  await expect(resposta.getByRole('listitem')).toHaveText(['Adubo [M1]', 'Diesel [M2]']);
  await expect(resposta.getByRole('cell', { name: 'R$ 1.625,00' })).toBeVisible();
  await expect(resposta).toContainText('Foram registradas duas parcelas [M1].');
  await expect(resposta.locator('iframe, img')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('captura respostas reais da OpenAI sobre o banco de demonstração', async ({ page }) => {
  test.skip(process.env.FARMFIN_N3_LIVE !== '1', 'Requer banco de demonstração e chave de API.');
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1440, height: 1080 });
  await mkdir('docs/etapa-3', { recursive: true });
  const casos = [
    {
      modo: 'simples',
      label: 'Busca simples',
      pergunta: 'Qual o valor e o vencimento de cada parcela da NF 45892?',
      trechos: [/1\.625,00/, /12\/12\/2026/, /12\/01\/2027/],
    },
    {
      modo: 'semantica',
      label: 'Busca semântica',
      pergunta:
        'Qual compra forneceu combustível para os tratores, de quem compramos e quanto custou?',
      trechos: [/diesel/i, /Posto Horizonte Rural/i, /3\.250,00/],
    },
  ];
  for (const caso of casos) {
    await page.getByRole('radio', { name: new RegExp(caso.label) }).check();
    await page.getByLabel('Sua pergunta').fill(caso.pergunta);
    const retorno = page.waitForResponse(
      (r) => new URL(r.url()).pathname === '/api/consulta' && r.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Consultar', exact: true }).click();
    const r = await retorno;
    const data = await r.json();
    expect(r.status(), data.error).toBe(200);
    expect(data.modo).toBe(caso.modo);
    const fonte = data.fontes.find((f: { titulo: string }) => f.titulo.includes('45892'));
    expect(fonte).toBeDefined();
    expect(data.resposta).toContain('[' + fonte.id + ']');
    for (const trecho of caso.trechos) expect(data.resposta).toMatch(trecho);
    await expect(page.getByRole('heading', { name: 'Resposta da IA' })).toBeVisible();
    await page.locator('summary').filter({ hasText: 'NF 45892' }).click();
    await page.getByRole('heading', { name: 'Consulta financeira' }).scrollIntoViewIfNeeded();
    await page.screenshot({
      path: 'docs/etapa-3/busca-' + caso.modo + '.png',
      fullPage: true,
      animations: 'disabled',
      style: 'nextjs-portal {display:none !important}',
    });
  }
});
