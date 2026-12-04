/* Endereços externos no código do site (tarefa S2, 04/12/2026).
   O app só pode falar com os servidores que a política de segurança (CSP, connect-src do vercel.json) libera: hoje o Supabase e o ViaCEP.
   Este teste varre site/src, site/*.js e site/*.html atrás de endereços (http, https, ws, wss e "//dominio") e falha se aparecer um
   que não esteja na política nem na lista de EXCEÇÕES abaixo. Assim ninguém acrescenta um serviço externo (que passaria a receber
   dado de saúde ou o IP de quem usa) sem decidir e registrar.
   Endereço novo:
   - se o app vai BUSCAR algo nele (fetch): é serviço externo novo que recebe dado. Caso essencial: perguntar ao usuário, pôr na CSP
     (vercel.json, e trocar o marcador do index.html) e registrar em BACKEND.md / seguranca/.
   - se não é uma requisição (nome de padrão, link que a própria pessoa abre): pôr em EXCECOES com o motivo. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join, relative, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const SITE = fileURLToPath(new URL('../../../site/', import.meta.url));

/* Endereços que aparecem no código mas NÃO são requisições do app. Cada um vale só nos arquivos listados (prefixo exato). */
const EXCECOES = [
  {prefixo: 'http://www.w3.org/2000/svg', arquivos: ['src/ui/account.js'],
   motivo: 'nome do padrão SVG (xmlns) no desenho da tela de entrada; o navegador não acessa esse endereço'},
  {prefixo: 'https://www.google.com/maps/search/?api=1&query=', arquivos: ['src/ui/bits.js'],
   motivo: 'link "abrir no mapa" da ficha do paciente: só abre se a pessoa tocar (nova aba, fora do app); endereço fixo, texto codificado (T8 de 30/11/2026)'},
];

function politica(){
  const vercel = JSON.parse(readFileSync(join(SITE, 'vercel.json'), 'utf8'));
  const csp = vercel.headers.find(h => h.source === '/(.*)').headers.find(h => h.key === 'Content-Security-Policy').value;
  const diretiva = csp.split(';').map(s => s.trim()).find(s => s.startsWith('connect-src '));
  assert.ok(diretiva, 'a CSP do vercel.json não tem connect-src');
  return diretiva.split(/\s+/).slice(1).filter(v => /^(https|wss):\/\//.test(v));
}

function arquivos(){
  const lista = [];
  const andar = d => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) andar(p); else if (/\.(js|mjs)$/.test(n)) lista.push(p); } };
  andar(join(SITE, 'src'));
  for (const n of readdirSync(SITE)) if (/\.(js|mjs|html)$/.test(n)) lista.push(join(SITE, n));
  return lista.map(p => relative(SITE, p).split(sep).join('/')).sort();
}

/* Endereço absoluto (http, https, ws, wss) ou relativo ao protocolo ("//dominio.tld/...") dentro de aspas. */
export function acharEnderecos(texto){
  const achados = [];
  for (const m of texto.matchAll(/\b(?:https?|wss?):\/\/[^\s'"`<>()\\]+/gi)) achados.push(m[0]);
  for (const m of texto.matchAll(/['"`]\/\/([a-z0-9-]+\.)+[a-z]{2,}[^\s'"`<>()\\]*/gi)) achados.push(m[0].slice(1));
  return achados;
}

const permitido = (end, arq, origens) => {
  if (origens.some(o => end === o || end.startsWith(o + '/') || end.startsWith(o + '?'))) return true;
  return EXCECOES.some(e => e.arquivos.includes(arq) && end.startsWith(e.prefixo));
};

test('o detector acha endereços absolutos, websocket e relativos ao protocolo (e não acha caminho local)', () => {
  assert.deepEqual(acharEnderecos("fetch('https://exemplo.invalid/x?y=1')"), ['https://exemplo.invalid/x?y=1']);
  assert.deepEqual(acharEnderecos('const u="http://a.b"'), ['http://a.b']);
  assert.deepEqual(acharEnderecos('new WebSocket(`wss://tempo-real.invalid/s`)'), ['wss://tempo-real.invalid/s']);
  assert.deepEqual(acharEnderecos("img.src='//rastreio.invalid/p.gif'"), ['//rastreio.invalid/p.gif']);
  assert.deepEqual(acharEnderecos("import x from './core/cep.js'; const c = '// comentário'; // https"), []);
});

test('nenhum endereço externo fora da política de segurança (connect-src) e das exceções registradas', () => {
  const origens = politica();
  const fora = [];
  for (const arq of arquivos()) {
    const texto = readFileSync(join(SITE, arq), 'utf8');
    for (const end of acharEnderecos(texto)) if (!permitido(end, arq, origens)) fora.push(arq + ': ' + end);
  }
  assert.deepEqual(fora, [], 'endereço externo sem registro. Se o app vai buscar algo nele, é serviço novo que recebe dado: '
    + 'perguntar ao usuário, liberar na CSP do vercel.json (e trocar o marcador do index.html) e documentar. '
    + 'Se não é requisição, acrescentar em EXCECOES neste teste, com o motivo.');
});

test('cada servidor liberado na política é usado pelo código (nada liberado à toa)', () => {
  const todos = arquivos().map(a => readFileSync(join(SITE, a), 'utf8')).join('\n');
  for (const o of politica()) assert.ok(todos.includes(o), o + ' está na CSP (connect-src) mas nenhum arquivo do site usa: tirar da política');
});

test('cada exceção registrada ainda aparece no arquivo indicado (lista sem sobras)', () => {
  for (const e of EXCECOES) for (const arq of e.arquivos)
    assert.ok(readFileSync(join(SITE, arq), 'utf8').includes(e.prefixo), e.prefixo + ' não aparece mais em ' + arq + ': tirar da lista');
});
