import type { Fonte } from './fontes';

const categorias = [
  {
    indicio: /\bpragas?\b/,
    classes: ['inseticida', 'acaricida', 'nematicida', 'moluscicida'],
    alvos: /\b(lagartas?|percevejos?|pulg(?:ao|oes)|acaros?|nematoides?|brocas?|vaquinhas?)\b/g,
  },
  {
    indicio: /\bdoencas?\b/,
    classes: ['fungicida', 'bactericida'],
    alvos: /\b(ferrugens?|ferrugem|oidios?|mancha[- ]alvo|antracnose|cercosporiose|mildio)\b/g,
  },
  {
    indicio: /\b(ervas? daninhas?|plantas? daninhas?|invasoras?|ervas? invasoras?)\b/,
    classes: ['herbicida'],
    alvos: /\b(buvas?|carurus?|capim[- ]amargoso|capim[- ]pe[- ]de[- ]galinha)\b/g,
  },
];

function normalizar(texto: string) {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function consultaDeControle(pergunta: string, fontes: Fonte[]) {
  const texto = normalizar(pergunta);
  const generica = /\b(defensivos?|controle biologico|fitossanitarios?)\b/.test(texto);
  const solicitadas = categorias.flatMap(({ indicio, classes, alvos }) => {
    const classe = new RegExp(`\\b(?:${classes.join('|')})s?\\b`);
    const alvosCitados = Array.from(texto.matchAll(alvos), ([alvo]) => alvo.replace(/s$/, ''));
    return generica || indicio.test(texto) || classe.test(texto) || alvosCitados.length
      ? [{ classes, classe, alvosCitados }]
      : [];
  });
  if (!solicitadas.length) return;

  const candidatos = fontes.filter((fonte) => {
    if (!/^(?:I\d|M\d|A-|PG-)/.test(fonte.id)) return false;
    const conteudo = normalizar(`${fonte.titulo} ${fonte.texto}`);
    if (/\bstatus inativo\b/.test(conteudo)) return false;
    return solicitadas.some(
      ({ classe, alvosCitados }) =>
        classe.test(conteudo) &&
        (!alvosCitados.length || alvosCitados.some((alvo) => conteudo.includes(alvo)))
    );
  });

  const usaLancamentos =
    /\b(nfs?|notas?|compr(?:a|as|amos|ei)|valores?|quanto|pago|pagamentos?|vencimentos?|fornecedores?|emissao|parcelas?)\b/.test(
      texto
    );
  const catalogo = candidatos.filter((fonte) => /^I\d/.test(fonte.id));
  return {
    fontes: !usaLancamentos && catalogo.length ? catalogo : candidatos,
    termos: solicitadas.flatMap(({ classes }) =>
      classes.flatMap((classe) => [classe, `${classe}s`])
    ),
  };
}
