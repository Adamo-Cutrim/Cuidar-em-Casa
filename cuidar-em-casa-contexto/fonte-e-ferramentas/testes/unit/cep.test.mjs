/* CEP: formatar enquanto digita, ler a resposta do serviço público (ViaCEP) com cuidado e buscar com tempo limite.
   src/core/cep.js (regras puras) e src/data/cep.js (rede). Nada do que vem de fora entra na tela sem passar por aqui. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {formatCep, cepCompleto, cepDigitos, lerRespostaCep} from '../../../site/src/core/cep.js';
import {buscarCep} from '../../../site/src/data/cep.js';

test('formata enquanto digita: 00000-000', () => {
  const passos = {'': '', '0': '0', '01001': '01001', '010010': '01001-0', '01001000': '01001-000'};
  for (const [d, esperado] of Object.entries(passos)) assert.equal(formatCep(d), esperado, d);
});
test('ignora o que não é número e não passa de 8 dígitos', () => {
  assert.equal(formatCep('01.001-000'), '01001-000');
  assert.equal(formatCep('01001-000999'), '01001-000');
  assert.equal(formatCep('abc'), '');
  assert.equal(formatCep(null), ''); assert.equal(formatCep(undefined), '');
  assert.equal(cepDigitos(' 01001-000 '), '01001000');
});
test('completo = exatamente 8 dígitos', () => {
  for (const c of ['01001000', '01001-000']) assert.equal(cepCompleto(c), true, c);
  for (const c of ['', '0100100', '01001-00', 'abc', null, undefined]) assert.equal(cepCompleto(c), false, String(c));
});
test('resposta normal: rua, bairro, cidade e UF', () => {
  const r = lerRespostaCep({cep: '01001-000', logradouro: 'Praça da Sé', complemento: 'lado ímpar', bairro: 'Sé', localidade: 'São Paulo', uf: 'SP'});
  assert.deepEqual(r, {rua: 'Praça da Sé', bairro: 'Sé', cidade: 'São Paulo', uf: 'SP'});
});
test('CEP que não existe (erro) ou resposta que não é um objeto: sem resultado', () => {
  for (const x of [{erro: 'true'}, {erro: true}, null, undefined, 'x', 5, [], [{logradouro: 'a'}]]) assert.equal(lerRespostaCep(x), null, JSON.stringify(x));
});
test('CEP geral da cidade (sem rua nem bairro) devolve só a cidade', () => {
  assert.deepEqual(lerRespostaCep({logradouro: '', bairro: '', localidade: 'Goiânia', uf: 'GO'}), {rua: '', bairro: '', cidade: 'Goiânia', uf: 'GO'});
});
test('campos que não são texto viram vazio e texto enorme é cortado em 300 caracteres', () => {
  const r = lerRespostaCep({logradouro: {a: 1}, bairro: 'B'.repeat(900), localidade: ['x'], uf: 12});
  assert.equal(r.rua, ''); assert.equal(r.bairro.length, 300); assert.equal(r.cidade, ''); assert.equal(r.uf, '12');
});
test('texto estranho vem como texto puro (a tela nunca o trata como HTML) e sem espaços nas pontas', () => {
  const r = lerRespostaCep({logradouro: '  <img src=x onerror=alert(1)>  ', bairro: 'ok', localidade: 'c', uf: 'SP'});
  assert.equal(r.rua, '<img src=x onerror=alert(1)>');
});

const resp = (corpo, status = 200) => ({ok: status >= 200 && status < 300, status, json: async () => corpo});
test('busca: monta o endereço só com o CEP (nenhum outro dado vai junto) e devolve o endereço', async () => {
  const urls = [];
  const r = await buscarCep('01001-000', {fetchFn: async (u, o) => { urls.push([u, o]); return resp({logradouro: 'Praça da Sé', bairro: 'Sé', localidade: 'São Paulo', uf: 'SP'}); }});
  assert.deepEqual(r, {ok: true, rua: 'Praça da Sé', bairro: 'Sé', cidade: 'São Paulo', uf: 'SP'});
  assert.equal(urls.length, 1);
  assert.match(urls[0][0], /^https:\/\/viacep\.com\.br\/ws\/01001000\/json\/$/);
  assert.equal(urls[0][1].credentials, 'omit'); assert.equal(urls[0][1].referrerPolicy, 'no-referrer'); assert.equal(urls[0][1].method || 'GET', 'GET');
  assert.equal(urls[0][1].body, undefined);
});
test('busca: CEP incompleto nem chega a pedir nada', async () => {
  let pediu = false;
  const r = await buscarCep('0100', {fetchFn: async () => { pediu = true; return resp({}); }});
  assert.deepEqual(r, {erro: 'invalido'}); assert.equal(pediu, false);
});
test('busca: CEP que não existe', async () => {
  assert.deepEqual(await buscarCep('99999999', {fetchFn: async () => resp({erro: 'true'})}), {erro: 'naoachado'});
});
test('busca: o serviço recusa o formato (400) = CEP inválido; outro erro HTTP = problema de rede', async () => {
  assert.deepEqual(await buscarCep('01001000', {fetchFn: async () => resp({}, 400)}), {erro: 'invalido'});
  assert.deepEqual(await buscarCep('01001000', {fetchFn: async () => resp({}, 503)}), {erro: 'rede'});
});
test('busca: sem conexão, resposta que não é JSON e resposta estranha viram erro de rede, sem estourar', async () => {
  assert.deepEqual(await buscarCep('01001000', {fetchFn: async () => { throw new TypeError('Failed to fetch'); }}), {erro: 'rede'});
  assert.deepEqual(await buscarCep('01001000', {fetchFn: async () => ({ok: true, status: 200, json: async () => { throw new SyntaxError('x'); }})}), {erro: 'rede'});
  assert.deepEqual(await buscarCep('01001000', {fetchFn: async () => resp('texto')}), {erro: 'rede'});
});
test('busca: resposta que demora mais que o tempo limite é abandonada', async () => {
  const t0 = Date.now();
  const r = await buscarCep('01001000', {timeoutMs: 80, fetchFn: (u, o) => new Promise((res, rej) => o.signal.addEventListener('abort', () => rej(new DOMException('abortado', 'AbortError'))))});
  assert.deepEqual(r, {erro: 'rede'}); assert.ok(Date.now() - t0 < 1500);
});

test('enderecoDe: rua, bairro e CEP, sem pedaços vazios (usado na ficha, no mapa e ao copiar)', async () => {
  const {enderecoDe} = await import('../../../site/src/core/cep.js');
  assert.equal(enderecoDe({endereco: 'Praça da Sé, 100', bairro: 'Sé', cep: '01001-000'}), 'Praça da Sé, 100, Sé, 01001-000');
  assert.equal(enderecoDe({endereco: 'Rua A', bairro: '', cep: ''}), 'Rua A');
  assert.equal(enderecoDe({endereco: '', bairro: '', cep: '01001-000'}), '01001-000');
  assert.equal(enderecoDe({}), ''); assert.equal(enderecoDe(null), '');
});

test('busca bloqueada pela política de segurança da página: avisa que foi bloqueada (e não "rede")', async () => {
  const ouvintes = {};
  globalThis.document = {addEventListener: (tipo, f) => { ouvintes[tipo] = f; }};
  try {
    const {buscarCep: busca} = await import('../../../site/src/data/cep.js?bloqueio');
    assert.equal(typeof ouvintes.securitypolicyviolation, 'function', 'o módulo precisa ouvir securitypolicyviolation');
    // o navegador avisa do bloqueio e a busca falha em seguida
    const r = await busca('01001000', {fetchFn: async () => { ouvintes.securitypolicyviolation({blockedURI: 'https://viacep.com.br/ws/01001000/json/'}); throw new TypeError('Failed to fetch'); }});
    assert.deepEqual(r, {erro: 'bloqueado'});
    // um bloqueio de OUTRO endereço não conta
    const r2 = await busca('01001000', {fetchFn: async () => { ouvintes.securitypolicyviolation({blockedURI: 'https://outro.com/x'}); throw new TypeError('Failed to fetch'); }});
    assert.deepEqual(r2, {erro: 'rede'});
    // falha comum de rede, sem bloqueio
    assert.deepEqual(await busca('01001000', {fetchFn: async () => { throw new TypeError('Failed to fetch'); }}), {erro: 'rede'});
  } finally { delete globalThis.document; }
});
