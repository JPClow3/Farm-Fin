const meses = [
  'janeiro',
  'fevereiro',
  'marco',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const mesPorExtenso = new RegExp(
  `(?<!\\d de )\\b(${meses.join('|')})\\s+(?:de\\s+)?([1-9]\\d{3})\\b`,
  'g'
);

export type Periodo = {
  inicio: string;
  fim: string;
  data: 'emissao' | 'vencimento' | 'pagamento';
};

export function mesDaConsulta(pergunta: string): Omit<Periodo, 'data'> | undefined {
  const texto = pergunta.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const referencias = [
    ...Array.from(texto.matchAll(mesPorExtenso), ([, mes, ano]) => ({
      ano,
      mes: meses.indexOf(mes) + 1,
    })),
    ...Array.from(
      texto.matchAll(/(?<![\d/])(0?[1-9]|1[0-2])\/([1-9]\d{3})\b/g),
      ([, mes, ano]) => ({
        ano,
        mes: Number(mes),
      })
    ),
    ...Array.from(texto.matchAll(/\b([1-9]\d{3})-(0[1-9]|1[0-2])(?![\d-])/g), ([, ano, mes]) => ({
      ano,
      mes: Number(mes),
    })),
  ];
  if (new Set(referencias.map(({ ano, mes }) => `${ano}-${mes}`)).size !== 1) return;
  const [{ ano, mes }] = referencias;
  if (ano === '9999' && mes === 12) return;
  const dataISO = (ano: string, mes: number) => `${ano}-${String(mes).padStart(2, '0')}-01`;
  return {
    inicio: dataISO(ano, mes),
    fim: mes === 12 ? dataISO(String(Number(ano) + 1), 1) : dataISO(ano, mes + 1),
  };
}

export function periodoDaConsulta(pergunta: string): Periodo | undefined {
  const mes = mesDaConsulta(pergunta);
  if (!mes) return;
  const texto = pergunta.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

  const pagamento =
    /\b(pagamentos?|pag[oa]s?|pagamos|paguei|pagou|desembolsos?|desembolsad[oa]s?|baixad[oa]s?)\b/.test(
      texto
    );
  const vencimento = /\b(vencimentos?|vencid[oa]s?|vencem?|venceram|vencerao)\b/.test(texto);
  const emissao = /\b(emissao|emitid[oa]s?|emitiram)\b/.test(texto);
  if (Number(pagamento) + Number(vencimento) + Number(emissao) > 1) return;

  const contasAPagar = /\bcontas? a pagar\b/.test(texto) && !/\b(nfs?|notas?)\b/.test(texto);
  const data = pagamento
    ? 'pagamento'
    : vencimento || (!emissao && contasAPagar)
      ? 'vencimento'
      : 'emissao';
  return { ...mes, data };
}
