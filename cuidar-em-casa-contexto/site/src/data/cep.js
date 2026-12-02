/* Consulta de CEP no serviço público ViaCEP (https://viacep.com.br). Só o CEP sai do app: nenhum nome, telefone ou outro dado do
   paciente vai junto, e o pedido não leva cookie nem a página de origem. Se o serviço estiver fora do ar, o app segue normal. */
import {cepCompleto, cepDigitos, lerRespostaCep} from '../core/cep.js';
const BASE = 'https://viacep.com.br/ws/';
/* -> {ok:true, rua, bairro, cidade, uf} | {erro:'invalido'|'naoachado'|'rede'} */
export async function buscarCep(cep, opts) {
  const o = opts || {};
  if (!cepCompleto(cep)) return {erro: 'invalido'};
  const fetchFn = o.fetchFn || ((u, init) => fetch(u, init));
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), o.timeoutMs || 8000) : null;
  try {
    const r = await fetchFn(BASE + cepDigitos(cep) + '/json/', {method: 'GET', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl ? ctl.signal : undefined});
    if (r.status === 400) return {erro: 'invalido'};
    if (!r.ok) return {erro: 'rede'};
    const dados = await r.json();
    if (!dados || typeof dados !== 'object') return {erro: 'rede'};
    const e = lerRespostaCep(dados);
    return e ? Object.assign({ok: true}, e) : {erro: 'naoachado'};
  } catch (e) {
    return {erro: 'rede'};
  } finally {
    if (timer) clearTimeout(timer);
  }
}
