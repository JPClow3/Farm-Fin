import { z } from 'zod';
import { db } from '@/db';
import { getVerifiedSession } from '@/lib/session';
import { canViewModule } from '@/lib/permissions';
import { consumeRateLimit } from '@/lib/rateLimit';
import { consultaFontes, type Fonte } from '@/lib/consulta/fontes';
import { buscaSimples, buscaSemantica, dividirFontes } from '@/lib/consulta/busca';
import { embed, responder, modeloResposta, ErroOpenAI } from '@/lib/consulta/openai';
import { periodoDaConsulta } from '@/lib/consulta/periodo';

const entrada = z.object({
  pergunta: z.string().trim().min(3).max(600),
  modo: z.enum(['simples', 'semantica']),
});
const erro = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const sessao = await getVerifiedSession();
  if (!sessao || (sessao.kind === 'demo' && process.env.NODE_ENV === 'production'))
    return erro('Faça login para consultar os registros.', 401);
  if (!sessao.organizationId || !canViewModule(sessao.role, 'processador-nf'))
    return erro('Seu perfil não tem acesso a esta consulta.', 403);
  if (!request.headers.get('content-type')?.includes('application/json'))
    return erro('Envie uma pergunta em JSON.', 415);
  const input = entrada.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return erro('Selecione o modo e escreva uma pergunta de 3 a 600 caracteres.', 400);
  const limite = await consumeRateLimit([
    { key: 'consulta:' + sessao.subject, limit: 20, windowSeconds: 600 },
    { key: 'consulta:org:' + sessao.organizationId, limit: 100, windowSeconds: 600 },
  ]);
  if (!limite.allowed)
    return erro('Limite de consultas atingido. Tente novamente em alguns minutos.', 429);
  const { pergunta, modo } = input.data;
  const periodo = periodoDaConsulta(pergunta);
  if (periodo && periodo.data !== 'emissao' && !canViewModule(sessao.role, 'contas-a-pagar'))
    return erro('Seu perfil não tem acesso aos registros de contas a pagar.', 403);

  try {
    const { rows } = await db.execute<Fonte>(consultaFontes(sessao.organizationId, periodo));
    const totais = rows.filter((fonte) => fonte.id.startsWith('T-MES-'));
    const documentos = dividirFontes(rows.filter((fonte) => !fonte.id.startsWith('T-MES-')));
    const fontes =
      modo === 'simples'
        ? buscaSimples(pergunta, documentos)
        : await buscaSemantica(pergunta, documentos, sessao.organizationId, embed);
    if (periodo && modo === 'semantica' && fontes.length === 0)
      fontes.push(...buscaSimples(pergunta, documentos));
    fontes.push(...totais);
    const modelo = modeloResposta();
    const resposta = await responder(pergunta, fontes, modelo);
    return Response.json(
      { modo, modelo, resposta, fontes },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    if (error instanceof ErroOpenAI) return erro(error.message, 503);
    return erro(
      'Falha ao consultar os registros. Verifique a conexão do servidor e tente novamente.',
      500
    );
  }
}
