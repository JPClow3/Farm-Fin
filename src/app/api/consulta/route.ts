import { z } from 'zod';
import { db } from '@/db';
import { getVerifiedSession } from '@/lib/session';
import { canViewModule } from '@/lib/permissions';
import { consumeRateLimit } from '@/lib/rateLimit';
import { consultaFontes, type Fonte } from '@/lib/consulta/fontes';
import { buscaSimples, buscaSemantica, dividirFontes, type Modo } from '@/lib/consulta/busca';
import { embed, responder, modeloResposta, ErroOpenAI } from '@/lib/consulta/openai';
import { periodoDaConsulta } from '@/lib/consulta/periodo';
import { consultaDeControle } from '@/lib/consulta/controle';
import { fontesDoRelatorio, relatorioDaConsulta } from '@/lib/consulta/relatorios';

const entrada = z.object({
  pergunta: z.string().trim().min(3).max(600),
  modo: z.enum(['simples', 'semantica']),
});
const erro = (error: string, status: number) => Response.json({ error }, { status });

async function resultadoConsulta(modo: Modo, pergunta: string, fontes: Fonte[], resumo?: string) {
  const modelo = !resumo && fontes.length ? modeloResposta() : null;
  const resposta =
    resumo ??
    (modelo
      ? await responder(pergunta, fontes, modelo)
      : 'Não encontrei registros que respondam à pergunta.');
  return Response.json(
    { modo, modelo, resposta, fontes },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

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
  const org = sessao.organizationId;
  const relatorio = relatorioDaConsulta(pergunta, org);
  if (
    (relatorio?.financeiro || (periodo && periodo.data !== 'emissao')) &&
    !canViewModule(sessao.role, 'contas-a-pagar')
  )
    return erro('Seu perfil não tem acesso aos registros de contas a pagar.', 403);

  try {
    if (relatorio) {
      const { fontes, resposta } = await fontesDoRelatorio(relatorio, (consulta) =>
        db.execute(consulta)
      );
      const ordenadas =
        relatorio.ordenar && modo === 'semantica'
          ? await buscaSemantica(pergunta, fontes, org, embed)
          : [];
      return await resultadoConsulta(
        modo,
        pergunta,
        ordenadas.length ? ordenadas : fontes.slice(0, 6),
        resposta
      );
    }

    const { rows } = await db.execute<Fonte>(consultaFontes(org, periodo));
    const controle = consultaDeControle(pergunta, rows);
    const totais = controle ? [] : rows.filter((fonte) => fonte.id.startsWith('T-MES-'));
    const documentos = dividirFontes(
      controle?.fontes ?? rows.filter((fonte) => !fonte.id.startsWith('T-MES-'))
    );
    const busca = controle ? `${pergunta} ${controle.termos.join(' ')}` : pergunta;
    const fontes =
      modo === 'simples'
        ? buscaSimples(busca, documentos)
        : await buscaSemantica(pergunta, documentos, org, embed);
    if ((periodo || controle) && modo === 'semantica' && fontes.length === 0)
      fontes.push(...buscaSimples(busca, documentos));
    fontes.push(...totais);
    return await resultadoConsulta(modo, pergunta, fontes);
  } catch (error) {
    if (error instanceof ErroOpenAI) return erro(error.message, 503);
    return erro(
      'Falha ao consultar os registros. Verifique a conexão do servidor e tente novamente.',
      500
    );
  }
}
