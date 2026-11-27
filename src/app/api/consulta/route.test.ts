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
it('responde sobre ausência de evidência com contexto vazio', async () => {
  f.execute.mockResolvedValue({ rows: [] });
  await post('semantica');
  expect(fetchApi).toHaveBeenCalledTimes(1);
  expect(JSON.parse(JSON.parse(fetchApi.mock.calls[0][1].body).input).fontes).toEqual([]);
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
