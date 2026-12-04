/* Nenhuma migração fica esquecida nos ensaios em PostgreSQL (tarefa D3, 04/12/2026).
   Cada migração nova em backend/sql/ era incluída à mão na lista de cada ensaio; esquecer uma faz o ensaio testar um banco
   diferente do real sem ninguém perceber. Regras (levantadas em 04/12/2026 a partir dos ensaios existentes):
   1) backup/ensaio-local.sh monta o banco de ORIGEM do backup, que deve ser igual ao real: precisa de TODAS as migrações.
   2) fonte-e-ferramentas/testes/ensaio-*.sh ensaia UMA migração (a do comentário "Ensaio da migracao X.sql" da linha 2)
      sobre o banco como ele estava: precisa de todas as migrações com data até a dela (inclusive), e não precisa das
      posteriores (o ensaio retrata o momento em que a migração foi aplicada).
   Exceções (valem para todos os ensaios): migrações que se anulam e não deixam nada no banco real. Toda exceção nova
   precisa de motivo aqui. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const RAIZ = fileURLToPath(new URL('../../../', import.meta.url));
const SQL = join(RAIZ, 'backend', 'sql');
const TESTES = join(RAIZ, 'fonte-e-ferramentas', 'testes');

const EXCECOES = new Map([
  // v20b (uso sem internet com PIN): criada e removida no mesmo dia, 25/11/2026; o banco real não tem nada dela.
  ['2026-11-25_segredo_do_aparelho.sql', 'criada e desfeita em 25/11/2026 (v20b revertida)'],
  ['2026-11-25_remove_segredo_do_aparelho.sql', 'só desfaz a anterior'],
]);

// Todas as migrações, com caminho relativo a backend/sql (as de 17/11 ficam numa subpasta; LEIA-ME não é migração).
function migracoes() {
  const lista = [];
  for (const e of readdirSync(SQL, {withFileTypes: true})) {
    if (e.isDirectory()) {
      for (const f of readdirSync(join(SQL, e.name))) if (f.endsWith('.sql')) lista.push(e.name + '/' + f);
    } else if (e.name.endsWith('.sql')) lista.push(e.name);
  }
  return lista.sort();
}
const nome = m => m.split('/').pop();
const data = m => m.match(/^(\d{4}-\d{2}-\d{2})/)[1];   // a subpasta 2026-11-17/ dá a data às migrações de dentro

// Migrações que o script aplica: "$SQL/arquivo.sql" e o curinga "$SQL"/2026-11-17/2026*.sql.
function referenciadas(texto, todas) {
  const achadas = new Set();
  for (const m of texto.matchAll(/\$SQL"?\/([\w.*\/-]+\.sql)/g)) {
    const padrao = new RegExp('^' + m[1].replace(/[.]/g, '\\.').replace(/\*/g, '[^/]*') + '$');
    for (const f of todas) if (padrao.test(f)) achadas.add(f);
  }
  return achadas;
}
const ler = p => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
function faltando(exigidas, texto, todas) {
  const tem = referenciadas(texto, todas);
  return exigidas.filter(m => !EXCECOES.has(nome(m)) && !tem.has(m));
}

const TODAS = migracoes();

test('há migrações e todas seguem o padrão de nome com data (AAAA-MM-DD)', () => {
  assert.ok(TODAS.length >= 10, TODAS.join(', '));
  for (const m of TODAS) assert.match(m, /^\d{4}-\d{2}-\d{2}/, m);
  for (const e of EXCECOES.keys()) assert.ok(TODAS.some(m => nome(m) === e), 'exceção sem arquivo: ' + e);
});

test('o ensaio do backup (backup/ensaio-local.sh) aplica TODAS as migrações (o banco de origem tem de ser igual ao real)', () => {
  const falta = faltando(TODAS, ler(join(RAIZ, 'backup', 'ensaio-local.sh')), TODAS);
  assert.deepEqual(falta, [], 'inclua na lista de migrações do backup/ensaio-local.sh: ' + falta.join(', '));
});

const ENSAIOS = readdirSync(TESTES).filter(f => /^ensaio-.*\.sh$/.test(f)).sort();

test('existem ensaios de migração em fonte-e-ferramentas/testes', () => {
  assert.ok(ENSAIOS.length >= 3, ENSAIOS.join(', '));
});

for (const ensaio of ENSAIOS) {
  test(`${ensaio} aplica todas as migrações até a data da que ele ensaia`, () => {
    const texto = ler(join(TESTES, ensaio));
    const alvo = texto.split('\n')[1].match(/Ensaio da migracao (\S+\.sql)/);
    assert.ok(alvo, `a linha 2 de ${ensaio} deve dizer "# Ensaio da migracao AAAA-MM-DD_nome.sql ..."`);
    const m = TODAS.find(x => nome(x) === alvo[1]);
    assert.ok(m, `${ensaio} ensaia ${alvo[1]}, que não existe em backend/sql`);
    assert.ok(referenciadas(texto, TODAS).has(m), `${ensaio} não aplica a própria migração ${alvo[1]}`);
    const exigidas = TODAS.filter(x => data(x) <= data(m));
    const falta = faltando(exigidas, texto, TODAS);
    assert.deepEqual(falta, [], `inclua na lista de ${ensaio}: ` + falta.join(', '));
  });
}
