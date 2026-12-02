/* CEP: formatar e ler a resposta do serviço de consulta. Sem DOM, sem rede, sem estado. */
import {SHORT} from './limits.js';
export const cepDigitos = s => String(s == null ? '' : s).replace(/\D/g, '').slice(0, 8);
/* 01001000 -> 01001-000, aos poucos enquanto a pessoa digita. */
export function formatCep(s) {
  const d = cepDigitos(s);
  return d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d;
}
export const cepCompleto = s => cepDigitos(s).length === 8 && String(s).replace(/\D/g, '').length === 8;
/* CEP como é guardado no paciente: 00000-000, ou vazio. 8 números (com ou sem hífen/pontos) são formatados; o resto vira vazio. */
export const cepGuardado = s => typeof s === 'string' && cepCompleto(s) && /^[\d.\s-]*$/.test(s) ? formatCep(s) : '';
/* Endereço para a ficha, o mapa e o botão de copiar: rua, bairro e CEP (o CEP ajuda o mapa a achar a cidade certa). */
export const enderecoDe = p => p ? [p.endereco, p.bairro, p.cep].filter(Boolean).join(', ') : '';
const txt = v => typeof v === 'string' ? v.trim().slice(0, SHORT) : (typeof v === 'number' && isFinite(v) ? String(v) : '');
/* Resposta do ViaCEP -> {rua, bairro, cidade, uf}; null se o CEP não existe ou a resposta não faz sentido.
   Tudo é texto puro e com tamanho limitado: o que vem de fora nunca é tratado como HTML. */
export function lerRespostaCep(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o) || o.erro) return null;
  return {rua: txt(o.logradouro), bairro: txt(o.bairro), cidade: txt(o.localidade), uf: txt(o.uf)};
}
