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
