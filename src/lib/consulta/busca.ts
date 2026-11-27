import type { Fonte } from './fontes';
import { normalizeNumeroNota } from '../administrativo';

export type Modo = 'simples' | 'semantica';
export type Resultado = { resposta: string; fontes: Fonte[]; modelo: string | null; modo: Modo };

const comuns = new Set(
  'a ao aos as com como da das de do dos e em essa esse esta este foi ha me na nas no nos o os ou para pela pelo por qual quais quando que se um uma uns umas'.split(
    ' '
  )
);

function termos(texto: string) {
  const normal = texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return new Set(
    (normal.match(/\d+(?:\.\d+)+|[a-z0-9]+/g) ?? [])
      .map((t) => (/^\d/.test(t) ? normalizeNumeroNota(t) : t))
      .filter((t) => !comuns.has(t))
  );
}

// Termos raros (número de nota ou produto) pesam mais na ordenação.
export function buscaSimples(pergunta: string, fontes: Fonte[]): Fonte[] {
  const consulta = termos(pergunta);
  const notas = Array.from(
    pergunta.matchAll(
      /\b(?:nf(?:-?e)?|nota(?:\s+fiscal)?)\s*(?:n[º°.]?\s*)?([0-9][0-9.]*)(?![\w.-])/gi
    ),
    (match) => normalizeNumeroNota(match[1])
  );
  if (notas.length) {
    fontes = fontes.filter((f) => {
      const numero = f.titulo.match(/\bNF\s+([0-9.]+)$/i)?.[1];
      return (
        numero &&
        (notas.includes(normalizeNumeroNota(numero)) || consulta.has(normalizeNumeroNota(numero)))
      );
    });
  }
  const docs = fontes.map((fonte) => ({
    fonte,
    termos: termos(fonte.titulo + ' ' + fonte.texto),
    titulo: termos(fonte.titulo),
  }));
  const scores = new Map<Fonte, number>();
  for (const termo of consulta) {
    const matches = docs.filter((doc) => doc.termos.has(termo));
    const peso = Math.log(1 + docs.length / (1 + matches.length));
    for (const doc of matches)
      scores.set(doc.fonte, (scores.get(doc.fonte) ?? 0) + peso * (doc.titulo.has(termo) ? 2 : 1));
  }
  return [...scores]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([fonte]) => fonte);
}

export function cosseno(a: number[], b: number[]) {
  if (!a.length || a.length !== b.length) throw new Error('Dimensões de embedding inválidas.');
  let dot = 0,
    normA = 0,
    normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] ** 2;
    normB += b[i] ** 2;
  }
  return normA && normB ? dot / Math.sqrt(normA * normB) : 0;
}

// Um movimento pode conter centenas de produtos. Partes pequenas mantêm cada
// entrada dentro do limite do modelo e permitem citar o trecho recuperado.
export function dividirFontes(fontes: Fonte[]): Fonte[] {
  return fontes.flatMap((fonte) => {
    if (fonte.texto.length <= 1600) return [fonte];
    const partes: Fonte[] = [];
    let restante = fonte.texto;
    while (restante) {
      const espaco = restante.lastIndexOf(' ', 1600);
      const fim = restante.length <= 1600 ? restante.length : espaco > 1200 ? espaco : 1600;
      const indice = partes.length + 1;
      partes.push({
        id: fonte.id + '-' + indice,
        titulo: fonte.titulo,
        texto: restante.slice(0, fim),
      });
      restante = restante.slice(fim).trimStart();
    }
    return partes;
  });
}

export type Embed = (textos: string[]) => Promise<number[][]>;

// O cache é apenas uma otimização. Cada consulta relê o banco e só reutiliza
// o vetor se a organização e o conteúdo atual da fonte forem idênticos.
const cache = new Map<string, number[]>();
export async function buscaSemantica(pergunta: string, fontes: Fonte[], org: string, embed: Embed) {
  if (!fontes.length) return [];
  const [query] = await embed([pergunta]);
  const resultados: { fonte: Fonte; score: number }[] = [];
  for (let i = 0; i < fontes.length; i += 32) {
    const lote = fontes.slice(i, i + 32).map((fonte) => {
      const texto = fonte.titulo + '\n' + fonte.texto;
      const chave = JSON.stringify([org, texto]);
      return { fonte, texto, chave, vetor: cache.get(chave) };
    });
    const faltantes = lote.filter((doc) => !doc.vetor);
    if (faltantes.length) {
      const vetores = await embed(faltantes.map((doc) => doc.texto));
      faltantes.forEach((doc, index) => {
        doc.vetor = vetores[index];
        if (cache.size >= 1500) cache.delete(cache.keys().next().value!);
        cache.set(doc.chave, doc.vetor);
      });
    }
    for (const doc of lote)
      resultados.push({ fonte: doc.fonte, score: cosseno(query, doc.vetor!) });
  }
  return resultados
    .filter((r) => r.score >= 0.18)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((r) => r.fonte);
}
