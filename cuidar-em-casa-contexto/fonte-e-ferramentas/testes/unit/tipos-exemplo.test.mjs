// Tipos de atendimento que so existem por causa dos dados de exemplo (BACKEND.md secao 11 item 16; tarefa D4, 04/12/2026).
// Decisao: com os exemplos na tela, gravar algo NAO leva ao banco (service_types) os nomes de tipo que so os exemplos usam
// (ex.: "Curativo pós-cirúrgico"); os tipos padrao (TIPOS_ATEND) e os que a pessoa usa em dado real continuam indo.
// "Apagar dados de exemplo" tira esses nomes da lista, senao iriam ao banco na gravacao seguinte.
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeDemo, TIPOS_ATEND} from '../../../site/src/app/catalog.js';
import {desiredRows} from '../../../site/src/data/rows.js';
import {tiposSoDosExemplos, apagarTiposDosExemplos} from '../../../site/src/domain/tipos.js';

const USER = 'bbbbbbbb-1111-4111-8111-000000000001';
const U = n => 'aaaaaaaa-0000-4000-8000-' + String(n).padStart(12, '0');
const SO_EXEMPLO = ['Avaliação e sinais vitais', 'Curativo pós-cirúrgico'];
const nomes = D => [...D.service_types.values()].map(r => r.nome).sort((a, b) => a.localeCompare(b, 'pt-BR'));
const ordena = l => l.slice().sort((a, b) => a.localeCompare(b, 'pt-BR'));
const pacienteReal = extra => ({id: U(11), nome: 'Maria', empresaId: '', valor: 100, ...extra});

test('os exemplos de hoje trazem exatamente 2 tipos que não são padrão (se o catálogo mudar, revise este teste)', () => {
  const s = makeDemo();
  assert.deepEqual(ordena(s.tipos.filter(t => !TIPOS_ATEND.includes(t))), SO_EXEMPLO);
  assert.deepEqual([...tiposSoDosExemplos(s, TIPOS_ATEND)].sort(), SO_EXEMPLO.map(t => t.toLowerCase()).sort());
});

test('com os exemplos na tela, gravar um paciente real leva ao banco só os tipos padrão', () => {
  const s = makeDemo(); s.patients.push(pacienteReal());
  assert.deepEqual(nomes(desiredRows(s, USER, new Map())), ordena(TIPOS_ATEND));
});

test('tipo dos exemplos usado num atendimento REAL vai para o banco (sem diferenciar maiúscula e espaços)', () => {
  const s = makeDemo(); s.patients.push(pacienteReal());
  s.visits.push({id: U(21), pacienteId: U(11), date: '2026-12-04', hora: '08:00', tipo: '  curativo PÓS-cirúrgico ', obs: '', status: 'agendado'});
  const n = nomes(desiredRows(s, USER, new Map()));
  assert.ok(n.includes('Curativo pós-cirúrgico'), n.join(', '));
  assert.ok(!n.includes('Avaliação e sinais vitais'), n.join(', '));
});

test('tipo dos exemplos usado na recorrência de um paciente REAL vai para o banco', () => {
  const s = makeDemo();
  s.patients.push(pacienteReal({rec: {ativo: true, dias: [1], hora: '09:00', tipo: 'Avaliação e sinais vitais', inicio: '2026-12-01', fim: ''}}));
  const n = nomes(desiredRows(s, USER, new Map()));
  assert.ok(n.includes('Avaliação e sinais vitais'), n.join(', '));
  assert.ok(!n.includes('Curativo pós-cirúrgico'), n.join(', '));
});

test('tipo criado pela pessoa (fora dos exemplos e dos padrões) vai para o banco mesmo com exemplos na tela', () => {
  const s = makeDemo(); s.tipos.push('Troca de sonda');
  assert.ok(nomes(desiredRows(s, USER, new Map())).includes('Troca de sonda'));
});

test('sem exemplos, nenhum tipo é filtrado (inclusive um que tenha o mesmo nome de um tipo dos exemplos)', () => {
  const s = {patients: [pacienteReal()], companies: [], visits: [], tipos: ['Consulta', 'Curativo pós-cirúrgico']};
  assert.equal(tiposSoDosExemplos(s, TIPOS_ATEND).size, 0);
  assert.deepEqual(nomes(desiredRows(s, USER, new Map())), ['Consulta', 'Curativo pós-cirúrgico']);
});

test('"Apagar dados de exemplo": tira da lista os tipos que só os exemplos usavam e mantém padrões, criados e usados em dado real', () => {
  const s = makeDemo(); s.tipos.push('Troca de sonda'); s.patients.push(pacienteReal());
  s.visits.push({id: U(21), pacienteId: U(11), date: '2026-12-04', hora: '08:00', tipo: 'Avaliação e sinais vitais', obs: '', status: 'agendado'});
  apagarTiposDosExemplos(s, TIPOS_ATEND);
  assert.deepEqual(ordena(s.tipos), ordena(TIPOS_ATEND.concat(['Troca de sonda', 'Avaliação e sinais vitais'])));
  // depois de tirar os exemplos (como o botão faz), a gravação não leva mais "Curativo pós-cirúrgico"
  s.patients = s.patients.filter(x => !x.ex); s.companies = s.companies.filter(x => !x.ex); s.visits = s.visits.filter(x => !x.ex);
  assert.ok(!nomes(desiredRows(s, USER, new Map())).includes('Curativo pós-cirúrgico'));
});

test('"Apagar dados de exemplo" sem lista própria de tipos (tipos indefinido) não quebra nem cria a lista', () => {
  const s = makeDemo(); delete s.tipos;
  apagarTiposDosExemplos(s, TIPOS_ATEND);
  assert.equal(s.tipos, undefined);
});
