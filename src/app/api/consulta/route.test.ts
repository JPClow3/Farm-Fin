// @vitest-environment node
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { POST } from './route';
const f = vi.hoisted(() => ({ session: vi.fn(), limit: vi.fn(), execute: vi.fn() }));
vi.mock('@/db', () => ({ db: { execute: f.execute } }));
vi.mock('@/lib/session', () => ({ getVerifiedSession: f.session }));
vi.mock('@/lib/rateLimit', () => ({ consumeRateLimit: f.limit }));
const pergunta = 'Quando vence a nota fiscal 410?';
const nota = { id: 'M33', titulo: 'NF 410', texto: 'Vence em 2026-12-05.' };
function post(modo = 'simples', q = pergunta) {
  return POST(
    new Request('http://localhost/api/consulta', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pergunta: q, modo }),
    })
  );
}
const fetchApi = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', fetchApi);
  vi.stubEnv('OPENAI_API_KEY', 'chave-ficticia');
  f.session.mockResolvedValue({ role: 'Contador', organizationId: 'org-33', subject: 'teste' });
  f.limit.mockResolvedValue({ allowed: true });
  f.execute.mockResolvedValue({ rows: [nota] });
  fetchApi.mockImplementation(async (url: string, req: RequestInit) => {
    const body = JSON.parse(req.body as string);
    if (url.endsWith('/embeddings'))
      return Response.json({
        data: body.input.map((_: string, index: number) => ({
          index,
          embedding: Array(512).fill(0.1),
        })),
      });
    return Response.json({
      status: 'completed',
      output: [
        { type: 'reasoning' },
        { type: 'message', content: [{ type: 'output_text', text: 'Vence em 05/12/2026 [M33].' }] },
      ],
    });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it.each(['simples', 'semantica'])(
  'envia apenas as fontes recuperadas e a pergunta à Responses API (%s)',
  async (modo) => {
    const response = await post(modo);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      modo,
      fontes: [nota],
      resposta: expect.stringContaining('[M33]'),
    });
    const requests = fetchApi.mock.calls;
    expect(requests.filter(([url]) => url.endsWith('/embeddings'))).toHaveLength(
      modo === 'simples' ? 0 : 2
    );
    expect(JSON.parse(JSON.parse(requests.at(-1)![1].body).input)).toEqual({
      pergunta,
      fontes: [nota],
    });
  }
);
it('responde de forma curta sem chamar o modelo quando faltam registros', async () => {
  f.execute.mockResolvedValue({ rows: [] });
  const response = await post('semantica');
  expect(await response.json()).toMatchObject({
    resposta: 'Não encontrei registros que respondam à pergunta.',
    modelo: null,
    fontes: [],
  });
  expect(fetchApi).not.toHaveBeenCalled();
});

it.each(['simples', 'semantica'])(
  'exclui adubos da busca sobre pragas e doenças (%s)',
  async (modo) => {
    const fontes = [
      { id: 'I1', titulo: 'Produto · Adubo NPK para nutrição vegetal', texto: 'Status ATIVO' },
      { id: 'I2', titulo: 'Produto · Inseticida para lagartas', texto: 'Status ATIVO' },
      { id: 'I3', titulo: 'Produto · Fungicida para ferrugem', texto: 'Status ATIVO' },
    ];
    f.execute.mockResolvedValue({ rows: fontes });
    const pergunta = 'Quais insumos agrícolas temos para praga e doença?';
    const response = await post(modo, pergunta);
    expect(response.status).toBe(200);
    const dados = await response.json();
    expect(dados.fontes).toHaveLength(2);
    expect(dados.fontes).toEqual(expect.arrayContaining(fontes.slice(1)));
    expect(JSON.parse(JSON.parse(fetchApi.mock.calls.at(-1)![1].body).input).fontes).toEqual(
      dados.fontes
    );
  }
);

it('remove porcentagem indevida da moeda e preserva a proporção', async () => {
  fetchApi.mockResolvedValue(
    Response.json({
      status: 'completed',
      output: [
        {
          type: 'message',
          content: [{ type: 'output_text', text: 'R$ 1.625%,00 [M33]. Desconto de 12,5%.' }],
        },
      ],
    })
  );
  const response = await post();
  expect(await response.json()).toMatchObject({
    resposta: 'R$ 1.625,00 [M33]. Desconto de 12,5%.',
  });
});
it.each(['simples', 'semantica'])(
  'inclui o total agregado mesmo sem exemplos recuperados (%s)',
  async (modo) => {
    const total = {
      id: 'T-MES-PAGAMENTOS',
      titulo: 'Total de pagamentos registrados',
      texto: 'Mês de pagamento 2025-09. Organização inteira. Quantidade 0. Valor pago R$ 0',
    };
    f.execute.mockResolvedValue({ rows: [total] });
    const pergunta = 'Qual foi o total pago em setembro de 2025?';
    const response = await post(modo, pergunta);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ fontes: [total] });
    expect(fetchApi).toHaveBeenCalledTimes(1);
    expect(JSON.parse(JSON.parse(fetchApi.mock.calls[0][1].body).input)).toEqual({
      pergunta,
      fontes: [total],
    });
  }
);
it('interrompe antes da leitura e da API em sessões ou entradas inválidas', async () => {
  expect((await post('simples', '  ')).status).toBe(400);
  expect((await post('inválido')).status).toBe(400);
  f.limit.mockResolvedValue({ allowed: false });
  expect((await post()).status).toBe(429);
  f.session.mockResolvedValue({ role: 'Operador', organizationId: 'org-33' });
  expect((await post()).status).toBe(403);
  f.session.mockResolvedValue(null);
  expect((await post()).status).toBe(401);
  expect(f.execute).not.toHaveBeenCalled();
  expect(fetchApi).not.toHaveBeenCalled();
});
it('informa a falha sem inventar uma resposta ou expor o erro bruto do provedor', async () => {
  fetchApi.mockResolvedValue(Response.json({ error: 'private' }, { status: 429 }));
  const resposta = await post();
  expect(resposta.status).toBe(503);
  expect(await resposta.text()).not.toContain('private');
  vi.stubEnv('OPENAI_API_KEY', '');
  expect((await post()).status).toBe(503);
});
