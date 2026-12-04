/* Cabeçalhos de segurança do site (vercel.json) e a cópia da página que o navegador guarda.
   Achado em 02/12/2026: a busca de CEP falhou no navegador de quem já tinha aberto o site, porque a página principal (index.html)
   não mudou entre as versões, só os cabeçalhos mudaram (a política de segurança ganhou o ViaCEP). O servidor responde 304 ("não mudou")
   SEM o cabeçalho, e o navegador continua usando a política ANTIGA que guardou. Duas defesas, testadas aqui:
   1) a página principal nunca é guardada pelo navegador (Cache-Control: no-store);
   2) o index.html carrega um marcador da política; mudou o vercel.json, o marcador muda, a página muda e o ETag muda junto. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const SITE = fileURLToPath(new URL('../../../site/', import.meta.url));
const vercel = JSON.parse(readFileSync(join(SITE, 'vercel.json'), 'utf8'));
const html = readFileSync(join(SITE, 'index.html'), 'utf8');
const marcador = createHash('sha256').update(JSON.stringify(vercel.headers)).digest('hex').slice(0, 12);

test('a página principal nunca é guardada pelo navegador (no-store), para a política de segurança nunca ficar velha', () => {
  const h = vercel.headers.find(x => x.source === '/');
  assert.ok(h, 'falta a regra para a página principal ("/") no vercel.json');
  assert.ok(h.headers.some(x => x.key === 'Cache-Control' && /(^|,\s*)no-store(\s*,|$)/.test(x.value)), JSON.stringify(h));
});
test('index.html tem o marcador da política de segurança atual (se este teste falhar: mudou o vercel.json, troque o marcador)', () => {
  const m = html.match(/<!-- politica-de-seguranca: ([0-9a-f]{12}) -->/);
  assert.ok(m, 'falta a linha  <!-- politica-de-seguranca: ' + marcador + ' -->  no index.html');
  assert.equal(m[1], marcador, 'os cabeçalhos do vercel.json mudaram: troque o marcador do index.html para ' + marcador + ' (assim o ETag da página muda e nenhum navegador fica com a política velha)');
});
test('o marcador fica antes do <head> fechar e a página continua começando com o doctype', () => {
  assert.ok(html.startsWith('<!doctype html>'));
  assert.ok(html.indexOf('<!-- politica-de-seguranca:') < html.indexOf('</head>'));
});

/* Lista de verificação dos cabeçalhos (tarefa S4, 04/12/2026; tabela em seguranca/AUDITORIA_2026-11-16.md). */
const global = Object.fromEntries(vercel.headers.find(x => x.source === '/(.*)').headers.map(x => [x.key, x.value]));
test('lista de verificação: cabeçalhos de segurança em todas as respostas', () => {
  assert.match(global['Content-Security-Policy'], /default-src 'none'/);
  assert.match(global['Content-Security-Policy'], /frame-ancestors 'none'/);
  const hsts = global['Strict-Transport-Security'] || '';
  assert.ok(Number((hsts.match(/max-age=(\d+)/) || [])[1]) >= 31536000 && /includeSubDomains/.test(hsts), 'HSTS de pelo menos 1 ano com includeSubDomains: ' + hsts);
  assert.equal(global['X-Content-Type-Options'], 'nosniff');
  assert.equal(global['X-Frame-Options'], 'DENY');
  assert.equal(global['Referrer-Policy'], 'no-referrer');
  assert.equal(global['Cross-Origin-Opener-Policy'], 'same-origin');
  assert.equal(global['Cross-Origin-Resource-Policy'], 'same-origin', 'outros sites não podem embutir os arquivos do app (CORP)');
});
test('Permissions-Policy desliga os recursos do aparelho que o app não usa, e não bloqueia o que ele usa (copiar)', () => {
  const pp = global['Permissions-Policy'] || '';
  const negados = new Set([...pp.matchAll(/([a-z-]+)=\(\)/g)].map(m => m[1]));
  for (const f of ['camera', 'microphone', 'geolocation', 'payment', 'usb', 'bluetooth', 'serial', 'hid', 'midi',
    'accelerometer', 'gyroscope', 'magnetometer', 'display-capture', 'idle-detection', 'xr-spatial-tracking'])
    assert.ok(negados.has(f), 'Permissions-Policy deveria negar ' + f + ': ' + pp);
  assert.ok(!/clipboard-write/.test(pp), 'o app copia endereço e telefone (navigator.clipboard): não bloquear clipboard-write');
  /* Nome que o navegador não conhece vira aviso no console ("Unrecognized feature"). Conferidos no Chromium 159 em 04/12/2026;
     'browsing-topics' e 'interest-cohort' NÃO são mais reconhecidos. Para acrescentar um, conferir antes no navegador. */
  const conferidos = new Set(['camera', 'microphone', 'geolocation', 'payment', 'usb', 'bluetooth', 'serial', 'hid', 'midi',
    'accelerometer', 'gyroscope', 'magnetometer', 'display-capture', 'idle-detection', 'xr-spatial-tracking']);
  for (const f of pp.split(',').map(x => x.trim().split('=')[0])) assert.ok(conferidos.has(f), f + ': recurso não conferido no navegador');
});
test('lista de verificação: política de cache (página sempre nova, service worker sempre conferido)', () => {
  const de = src => Object.fromEntries((vercel.headers.find(x => x.source === src) || {headers: []}).headers.map(x => [x.key, x.value]));
  assert.match(de('/')['Cache-Control'] || '', /no-store/);
  assert.match(de('/sw.js')['Cache-Control'] || '', /no-cache|no-store/);
});
