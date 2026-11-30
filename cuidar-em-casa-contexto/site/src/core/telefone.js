/* Telefone brasileiro: (DD) NNNN-NNNN (fixo) ou (DD) NNNNN-NNNN (celular). Sem DOM, sem estado. */
function digitos(s) {
  let d = String(s == null ? '' : s).replace(/\D/g, '');
  if (d.length > 11 && d.slice(0, 2) === '55') d = d.slice(2);   /* colado com +55: tira o código do país */
  return d.slice(0, 11);
}
/* Formata aos poucos, enquanto a pessoa digita. */
export function formatTel(s) {
  const d = digitos(s);
  if (!d) return '';
  if (d.length <= 2) return '(' + d;
  const ddd = '(' + d.slice(0, 2) + ') ', n = d.slice(2);
  if (n.length <= 4) return ddd + n;
  const corte = n.length === 9 ? 5 : 4;
  return ddd + n.slice(0, corte) + '-' + n.slice(corte);
}
/* Completo: DDD + 8 (fixo) ou 9 (celular) dígitos. */
export function telCompleto(s) {
  const d = digitos(s);
  return d.length === 10 || d.length === 11;
}
/* Ao abrir um cadastro: número reconhecível aparece formatado; texto antigo escrito de outro jeito aparece como está. */
export function telParaCampo(s) {
  if (s == null || s === '') return '';
  const so = String(s).replace(/\D/g, '');
  return /^[\d\s()+.-]*$/.test(String(s)) && (so.length === 10 || so.length === 11 || (so.length > 11 && so.slice(0, 2) === '55')) ? formatTel(s) : String(s);
}
