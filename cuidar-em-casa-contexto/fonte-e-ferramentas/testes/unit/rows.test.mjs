// Testes de site/src/data/rows.js: estado do app <-> linhas das tabelas do Supabase (BACKEND.md secoes 9.2 e 9.6).
// Registram o comportamento ATUAL. Inclui ida e volta: estado -> linhas -> estado.
import test from 'node:test';
import assert from 'node:assert/strict';
import {T_ORDER, T_CONFLICT, dbId, tipoKey, dbTime, profRow, desiredRows, rowsToRaw} from '../../../site/src/data/rows.js';
import {hashUuid, isUuid} from '../../../site/src/core/ids.js';
import {renameTipoNoEstado, deleteTipoNoEstado} from '../../../site/src/domain/tipos.js';
import {normalize} from '../../../site/src/domain/validation.js';

const USER = 'bbbbbbbb-1111-4111-8111-000000000001';
const U = n => 'aaaaaaaa-0000-4000-8000-' + String(n).padStart(12, '0');

function estado() {
  return {
    companies: [
      {id: U(1), nome: 'Clinica A', tipo: 'Clinica', contato: 'zap', contatoTel: '(11) 3000-0101', valorPadrao: 120, pagamento: '30 dias', obs: 'o', cor: 2},
      {id: 'ex1', nome: 'Empresa Exemplo', ex: true, cor: 0}],
    patients: [
      {id: U(11), nome: 'Maria', nasc: '1944-03-12', tel: '1', respNome: 'Filha', respTel: '2', endereco: 'Rua A', bairro: 'Centro', cep: '01001-000', ref: 'perto', empresaId: U(1), valor: 150,
       condicoes: 'c', alergias: 'a', medicamentos: 'm', obs: 'x', rec: {ativo: true, dias: [1, 3], hora: '09:00', tipo: 'Curativo', inicio: '2026-11-01', fim: ''}, recExc: ['2026-11-11', '2026-11-18']},
      {id: U(12), nome: 'Joao', nasc: '', empresaId: 'removida', valor: null},
      {id: 'ex2', nome: 'Paciente Exemplo', ex: true, empresaId: 'ex1', valor: 10},
      {id: 'p-curto', nome: 'Ana', empresaId: '', valor: 80, rec: {ativo: false, dias: [], hora: '08:00', tipo: '', inicio: '2026-01-01', fim: '2026-12-31'}}],
    visits: [
      {id: U(21), pacienteId: U(11), date: '2026-11-10', hora: '08:30', tipo: 'Curativo', obs: 'n', status: 'feito', valorSnapshot: 150},
      {id: 'r-' + U(11) + '-2026-11-23', pacienteId: U(11), date: '2026-11-23', hora: '09:00', tipo: 'Curativo', obs: '', status: 'agendado', serie: U(11), serieData: '2026-11-23'},
      {id: U(23), pacienteId: U(11), date: '2026-11-24', hora: '10:00', tipo: '', obs: '', status: 'agendado', serie: U(12), serieData: '2026-11-24', manual: true},   // serie de OUTRO paciente: nao vira serie_data
      {id: 'v-virtual', pacienteId: U(11), date: '2026-11-25', hora: '09:00', tipo: '', obs: '', status: 'agendado', virtual: true},
      {id: 'v-ex', pacienteId: U(11), date: '2026-11-26', hora: '09:00', tipo: '', obs: '', status: 'agendado', ex: true},
      {id: 'v-orfao', pacienteId: 'nao-existe', date: '2026-11-27', hora: '09:00', tipo: '', obs: '', status: 'agendado'},
      {id: 'v-de-exemplo', pacienteId: 'ex2', date: '2026-11-28', hora: '09:00', tipo: '', obs: '', status: 'agendado'}],
    tipos: ['Curativo', '  Fisio  ', 'curativo', '', '   '],
    perfil: {nome: 'Dra. Bia', tel: '1', profissao: 'Enfermeira', registro: 'COREN 1', cidade: 'SP'},
  };
}

test('constantes: ordem das tabelas e chaves de conflito', () => {
  assert.deepEqual(T_ORDER, ['companies', 'patients', 'service_types', 'visits', 'recurrences', 'recurrence_exceptions']);   // v18b: service_types antes de quem a referencia
  assert.deepEqual(T_CONFLICT, {companies: 'id', patients: 'id', visits: 'id', recurrences: 'patient_id', recurrence_exceptions: 'patient_id,data', service_types: 'id'});
});

test('dbId: uuid fica como esta; o resto vira uuid fixo do usuario', () => {
  assert.equal(dbId(USER, U(1)), U(1));
  const d = dbId(USER, 'p-curto');
  assert.equal(d, hashUuid(USER + '|p-curto')); assert.ok(isUuid(d));
  assert.notEqual(d, dbId('outro-usuario', 'p-curto'));        // cada usuario tem o seu
});

test('tipoKey e dbTime', () => {
  assert.equal(tipoKey('  Curativo '), 'curativo'); assert.equal(tipoKey('Aplicação'), 'aplicação'); assert.equal(tipoKey(5), '5');
  assert.equal(dbTime('09:30:00'), '09:30'); assert.equal(dbTime('09:30'), '09:30'); assert.equal(dbTime(null), ''); assert.equal(dbTime(undefined), ''); assert.equal(dbTime(930), '');
});

test('profRow: sempre as 5 colunas e iniciado=true', () => {
  assert.deepEqual(profRow({nome: 'A', tel: 'T', profissao: 'P', registro: 'R', cidade: 'C', extra: 'x'}), {nome: 'A', tel: 'T', profissao: 'P', registro: 'R', cidade: 'C', iniciado: true});
  assert.deepEqual(profRow(undefined), {nome: '', tel: '', profissao: '', registro: '', cidade: '', iniciado: true});
  assert.deepEqual(profRow({nome: null, tel: undefined}), {nome: '', tel: '', profissao: '', registro: '', cidade: '', iniciado: true});
});

test('desiredRows: tabelas, chaves e exclusoes (exemplo, virtual, orfao)', () => {
  const D = desiredRows(estado(), USER, new Map());
  assert.deepEqual(Object.keys(D), T_ORDER);
  assert.ok(T_ORDER.every(t => D[t] instanceof Map));
  assert.equal(D.companies.size, 1); assert.equal(D.patients.size, 3);                  // sem os dois exemplos
  assert.equal(D.visits.size, 3);                                                        // so U(21), a materializada e U(23)
  assert.ok(![...D.visits.values()].some(v => ['v-virtual', 'v-ex', 'v-orfao', 'v-de-exemplo'].includes(v.id)));
  assert.equal(D.recurrences.size, 2);                                                   // p1 (ativa) e p-curto (desligada)
  assert.equal(D.recurrence_exceptions.size, 2);
});

test('desiredRows: linha de empresa', () => {
  const D = desiredRows(estado(), USER, new Map());
  assert.deepEqual(D.companies.get(U(1)), {id: U(1), user_id: USER, nome: 'Clinica A', tipo: 'Clinica', contato: 'zap', contato_tel: '(11) 3000-0101', valor_padrao: 120, pagamento: '30 dias', obs: 'o', cor: 2});
});

test('desiredRows: linha de paciente (empresa, nasc vazio, valor nulo, id curto)', () => {
  const D = desiredRows(estado(), USER, new Map());
  assert.deepEqual(D.patients.get(U(11)), {id: U(11), user_id: USER, company_id: U(1), nome: 'Maria', nasc: '1944-03-12', tel: '1', resp_nome: 'Filha', resp_tel: '2', endereco: 'Rua A', bairro: 'Centro', cep: '01001-000', ref: 'perto',
    valor: 150, condicoes: 'c', alergias: 'a', medicamentos: 'm', obs: 'x'});
  const joao = D.patients.get(U(12));
  assert.equal(joao.company_id, null);            // empresa removida: vira particular
  assert.equal(joao.nasc, null);                  // data vazia vira null
  assert.equal(joao.valor, null); assert.equal(joao.tel, ''); assert.equal(joao.obs, '');
  const ana = D.patients.get(dbId(USER, 'p-curto'));
  assert.equal(ana.id, hashUuid(USER + '|p-curto')); assert.equal(ana.company_id, null); assert.equal(ana.valor, 80);
});

test('desiredRows: paciente ligado a empresa de exemplo grava sem empresa', () => {
  const s = estado(); s.patients.push({id: U(13), nome: 'Real com empresa exemplo', empresaId: 'ex1', valor: 1});
  assert.equal(desiredRows(s, USER, new Map()).patients.get(U(13)).company_id, null);
});

test('desiredRows: recorrencia e excecoes', () => {
  const D = desiredRows(estado(), USER, new Map());
  assert.deepEqual(D.recurrences.get(U(11)), {patient_id: U(11), user_id: USER, ativo: true, dias: [1, 3], hora: '09:00', tipo: 'Curativo', inicio: '2026-11-01', fim: null, service_type_id: hashUuid(USER + '|tipo|curativo')});
  const ana = D.recurrences.get(dbId(USER, 'p-curto'));
  assert.deepEqual([ana.ativo, ana.dias, ana.fim], [false, [], '2026-12-31']);
  assert.deepEqual([...D.recurrence_exceptions.keys()], [U(11) + '|2026-11-11', U(11) + '|2026-11-18']);
  assert.deepEqual(D.recurrence_exceptions.get(U(11) + '|2026-11-18'), {patient_id: U(11), user_id: USER, data: '2026-11-18'});
  const s = estado(); const copia = s.patients[0].rec.dias; desiredRows(s, USER, new Map()).recurrences.get(U(11)).dias.push(9);
  assert.deepEqual(copia, [1, 3]);               // a linha tem copia da lista, nao a mesma
});

test('desiredRows: atendimento (serie_data so quando a serie e do proprio paciente)', () => {
  const D = desiredRows(estado(), USER, new Map());
  assert.deepEqual(D.visits.get(U(21)), {id: U(21), user_id: USER, patient_id: U(11), data: '2026-11-10', hora: '08:30', tipo: 'Curativo', obs: 'n', status: 'feito', serie_data: null, manual: false, valor_snapshot: 150, service_type_id: hashUuid(USER + '|tipo|curativo')});
  const idMat = dbId(USER, 'r-' + U(11) + '-2026-11-23');
  assert.equal(idMat, hashUuid(USER + '|r-' + U(11) + '-2026-11-23'));
  assert.equal(D.visits.get(idMat).serie_data, '2026-11-23'); assert.equal(D.visits.get(idMat).patient_id, U(11));
  assert.equal(D.visits.get(U(23)).serie_data, null);          // serie aponta para outro paciente
  assert.equal(D.visits.get(U(23)).manual, true);
});

test('desiredRows: tipos de atendimento reaproveitam o id que ja existe e ignoram repetidos e vazios', () => {
  const D = desiredRows(estado(), USER, new Map([['fisio', 'tid-fisio']]));
  assert.deepEqual([...D.service_types.entries()], [
    [hashUuid(USER + '|tipo|curativo'), {id: hashUuid(USER + '|tipo|curativo'), user_id: USER, nome: 'Curativo'}],   // "curativo" minusculo e repetido: fica o primeiro
    ['tid-fisio', {id: 'tid-fisio', user_id: USER, nome: 'Fisio'}]]);
  const s = estado(); delete s.tipos; assert.equal(desiredRows(s, USER, new Map()).service_types.size, 0);          // nunca criou lista: nada vai ao banco
  s.tipos = []; assert.equal(desiredRows(s, USER, new Map()).service_types.size, 0);
});

test('desiredRows: usuarios diferentes nunca produzem o mesmo id para dados com id curto', () => {
  const a = desiredRows(estado(), USER, new Map()), b = desiredRows(estado(), 'cccccccc-2222-4222-8222-000000000002', new Map());
  const curtoA = [...a.patients.keys()].filter(k => !k.startsWith('aaaaaaaa')), curtoB = [...b.patients.keys()].filter(k => !k.startsWith('aaaaaaaa'));
  assert.equal(curtoA.length, 1); assert.notEqual(curtoA[0], curtoB[0]);
});

test('desiredRows: nao altera o estado e e repetivel', () => {
  const s = estado(), antes = JSON.stringify(s);
  const a = desiredRows(s, USER, new Map()), b = desiredRows(s, USER, new Map());
  assert.equal(JSON.stringify(s), antes);
  for (const t of T_ORDER) assert.deepEqual([...a[t]], [...b[t]]);
});

test('E7 corrigido: depois de normalize, serieData invalida nao chega a serie_data da linha', () => {
  const s = normalize({companies: [], patients: [{id: U(11), nome: 'M', valor: 1}], visits: [{id: U(21), pacienteId: U(11), date: '2026-11-10', hora: '08:00', tipo: '', obs: '', status: 'agendado', serie: U(11), serieData: '2026-02-30'}]});
  const row = desiredRows(s, USER, new Map()).visits.get(U(21));
  assert.equal(row.serie_data, null); assert.equal(row.data, '2026-11-10');
});

// ---- rowsToRaw: do jeito que o banco devolve ----
const resposta = () => ({
  profile: [{nome: 'Dra. Bia', tel: '1', profissao: 'E', registro: 'R', cidade: 'SP', iniciado: true}],
  companies: [{id: U(1), nome: 'Clinica A', tipo: 'Clinica', contato: 'zap', contato_tel: '(11) 3000-0101', valor_padrao: 120, pagamento: '30', obs: 'o', cor: 2}],
  patients: [
    {id: U(11), company_id: U(1), nome: 'Maria', nasc: '1944-03-12', tel: '1', resp_nome: 'F', resp_tel: '2', endereco: 'R', bairro: 'C', cep: '01001-000', ref: 'r', valor: 150, condicoes: 'c', alergias: 'a', medicamentos: 'm', obs: 'x'},
    {id: U(12), company_id: null, nome: 'Joao', nasc: null, tel: '', resp_nome: '', resp_tel: '', endereco: '', bairro: '', cep: '', ref: '', valor: null, condicoes: '', alergias: '', medicamentos: '', obs: ''}],
  visits: [
    {id: U(21), patient_id: U(11), data: '2026-11-10', hora: '08:30:00', tipo: 'Curativo', obs: '', status: 'feito', serie_data: null, manual: false, valor_snapshot: 150},
    {id: U(22), patient_id: U(11), data: '2026-11-23', hora: '09:00:00', tipo: '', obs: '', status: 'agendado', serie_data: '2026-11-23', manual: true, valor_snapshot: null}],
  recurrences: [{patient_id: U(11), ativo: true, dias: [1, 3], hora: '09:00:00', tipo: 'Curativo', inicio: '2026-11-01', fim: null}],
  exceptions: [{patient_id: U(11), data: '2026-11-11'}, {patient_id: U(11), data: '2026-11-18'}],
  serviceTypes: [{id: 't1', nome: 'Curativo'}, {id: 't2', nome: 'Fisio'}],
});

test('rowsToRaw: converte as linhas do banco para o formato do app', () => {
  const {raw, p, tipoIds} = rowsToRaw(resposta());
  assert.deepEqual(raw.companies, [{id: U(1), nome: 'Clinica A', tipo: 'Clinica', contato: 'zap', contatoTel: '(11) 3000-0101', valorPadrao: 120, pagamento: '30', obs: 'o', cor: 2}]);
  const [maria, joao] = raw.patients;
  assert.deepEqual([maria.empresaId, maria.respNome, maria.respTel, maria.nasc, maria.cep, joao.cep], [U(1), 'F', '2', '1944-03-12', '01001-000', '']);
  assert.deepEqual(maria.rec, {ativo: true, dias: [1, 3], hora: '09:00', tipo: 'Curativo', inicio: '2026-11-01', fim: ''});   // hora sem segundos, fim null vira ''
  assert.deepEqual(maria.recExc, ['2026-11-11', '2026-11-18']);
  assert.deepEqual([joao.empresaId, joao.nasc, joao.valor, 'rec' in joao, 'recExc' in joao], ['', '', null, false, false]);
  const [v1, v2] = raw.visits;
  assert.deepEqual(v1, {id: U(21), pacienteId: U(11), date: '2026-11-10', hora: '08:30', tipo: 'Curativo', obs: '', status: 'feito', valorSnapshot: 150});
  assert.deepEqual(v2, {id: U(22), pacienteId: U(11), date: '2026-11-23', hora: '09:00', tipo: '', obs: '', status: 'agendado', serie: U(11), serieData: '2026-11-23', manual: true});
  assert.deepEqual(raw.tipos, ['Curativo', 'Fisio']); assert.equal(raw.rev, 0);
  assert.deepEqual(raw.perfil, {nome: 'Dra. Bia', tel: '1', profissao: 'E', registro: 'R', cidade: 'SP'});
  assert.equal(p.iniciado, true);
  assert.deepEqual([...tipoIds], [['curativo', 't1'], ['fisio', 't2']]);
});

test('rowsToRaw: banco vazio e sem perfil', () => {
  const vazio = {profile: [], companies: [], patients: [], visits: [], recurrences: [], exceptions: [], serviceTypes: []};
  const {raw, p, tipoIds} = rowsToRaw(vazio);
  assert.deepEqual([raw.companies, raw.patients, raw.visits, raw.tipos, raw.perfil, p, tipoIds.size], [[], [], [], undefined, {}, null, 0]);
  assert.equal(rowsToRaw({...vazio, profile: null}).p, null);
  assert.equal(rowsToRaw({...vazio, profile: 'x'}).p, null);
});

// ---- ida e volta: estado -> linhas -> estado ----
function viraResposta(D, perfil) {
  const rows = t => [...D[t].values()];
  return {
    profile: [{...profRow(perfil)}],
    companies: rows('companies').map(({user_id, ...r}) => r), patients: rows('patients').map(({user_id, ...r}) => r),
    visits: rows('visits').map(({user_id, ...r}) => ({...r, hora: r.hora + ':00'})),
    recurrences: rows('recurrences').map(({user_id, ...r}) => ({...r, hora: r.hora + ':00'})),
    exceptions: rows('recurrence_exceptions').map(({user_id, ...r}) => r), serviceTypes: rows('service_types').map(({user_id, ...r}) => r)};
}
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const porId = l => l.slice().sort((a, b) => a.id < b.id ? -1 : 1);

test('ida e volta: o que o app grava e o que ele carrega de volta e igual (200 estados aleatorios)', () => {
  for (let it = 0; it < 200; it++) {
    const r = rng(500 + it), int = (a, b) => a + Math.floor(r() * (b - a + 1)), pick = a => a[Math.floor(r() * a.length)];
    const dia = () => '2026-' + String(int(1, 12)).padStart(2, '0') + '-' + String(int(1, 28)).padStart(2, '0');
    const companies = Array.from({length: int(0, 3)}, (_, i) => ({id: U(100 + i), nome: 'Emp ' + i, tipo: pick(['', 'Clinica']), contato: pick(['', 'x']), contatoTel: pick(['', '(11) 3000-0101']), valorPadrao: pick([null, 100, 150.5]), pagamento: '', obs: '', cor: int(0, 5)}));
    const patients = Array.from({length: int(1, 5)}, (_, i) => {
      const p = {id: U(200 + i), nome: 'Pac ' + i, nasc: pick(['', dia()]), tel: pick(['', '119']), respNome: '', respTel: '', endereco: pick(['', 'Rua']), bairro: '', cep: pick(['', '01001-000', '74000-000']), ref: '', empresaId: pick(['', ...companies.map(c => c.id)]),
        valor: pick([null, 0, 100, 80.5]), condicoes: '', alergias: pick(['', 'dipirona']), medicamentos: '', obs: ''};
      if (r() < 0.6) p.rec = {ativo: r() < 0.8, dias: Array.from(new Set(Array.from({length: int(1, 3)}, () => int(0, 6)))), hora: pick(['08:00', '09:30']), tipo: pick(['', 'Curativo']), inicio: dia(), fim: pick(['', dia()])};
      if (p.rec && !p.rec.dias.length) p.rec.ativo = false;
      if (r() < 0.4) p.recExc = Array.from(new Set(Array.from({length: int(1, 3)}, dia)));
      return p;
    });
    const visits = Array.from({length: int(0, 12)}, (_, i) => {
      const p = pick(patients), d = dia(), v = {id: U(300 + i), pacienteId: p.id, date: d, hora: pick(['08:00', '14:15']), tipo: pick(['', 'Curativo']), obs: pick(['', 'n']), status: pick(['agendado', 'feito', 'cancelado'])};
      if (r() < 0.4) { v.serie = p.id; v.serieData = d; } if (r() < 0.3) v.manual = true;
      if (v.status === 'feito') v.valorSnapshot = pick([null, 0, 80.5, 150]);
      return v;
    });
    const tipos = r() < 0.6 ? Array.from(new Set(Array.from({length: int(0, 4)}, () => pick(['Curativo', 'Fisio', 'Consulta', 'Coleta'])))) : undefined;
    const perfil = {nome: 'N', tel: '', profissao: '', registro: '', cidade: ''};
    const original = normalize({companies, patients, visits, tipos, perfil});
    const D = desiredRows(original, USER, new Map());
    const {raw} = rowsToRaw(viraResposta(D, original.perfil));
    const volta = normalize(raw);
    // o banco devolve as excecoes ordenadas por data (order=patient_id,data): a ordem delas nao conta na comparacao
    const norm = s => JSON.stringify({c: porId(s.companies), p: porId(s.patients).map(p => p.recExc ? {...p, recExc: p.recExc.slice().sort()} : p), v: porId(s.visits), t: s.tipos && s.tipos.length ? s.tipos : undefined});
    assert.equal(norm(volta), norm(original), 'estado ' + it);
  }
});

test('v18a: valor_snapshot na linha: so atendimento feito carrega valor; sem valor guardado vai null', () => {
  const st = estado();
  st.visits.push({id: U(31), pacienteId: U(11), date: '2026-11-12', hora: '08:00', tipo: '', obs: '', status: 'feito', valorSnapshot: null});
  st.visits.push({id: U(32), pacienteId: U(11), date: '2026-11-13', hora: '08:00', tipo: '', obs: '', status: 'feito'});                                  // dado antigo, sem o campo
  st.visits.push({id: U(33), pacienteId: U(11), date: '2026-11-14', hora: '08:00', tipo: '', obs: '', status: 'agendado', valorSnapshot: 77});          // nao deveria existir: nunca vai ao banco
  st.visits.push({id: U(34), pacienteId: U(11), date: '2026-11-15', hora: '08:00', tipo: '', obs: '', status: 'feito', valorSnapshot: 0});
  const D = desiredRows(st, USER, new Map());
  assert.equal(D.visits.get(U(21)).valor_snapshot, 150); assert.equal(D.visits.get(U(31)).valor_snapshot, null); assert.equal(D.visits.get(U(32)).valor_snapshot, null);
  assert.equal(D.visits.get(U(33)).valor_snapshot, null); assert.equal(D.visits.get(U(34)).valor_snapshot, 0);
  assert.ok([...D.visits.values()].every(r => 'valor_snapshot' in r));          // todas as linhas com as mesmas colunas (exigencia do envio em lote)
});

test('v18a: rowsToRaw: valor_snapshot so volta para atendimento feito; numerico vira numero', () => {
  const t = resposta();
  t.visits.push({id: U(35), patient_id: U(11), data: '2026-11-16', hora: '08:00:00', tipo: '', obs: '', status: 'feito', serie_data: null, manual: false, valor_snapshot: '80.50'});
  t.visits.push({id: U(36), patient_id: U(11), data: '2026-11-17', hora: '08:00:00', tipo: '', obs: '', status: 'feito', serie_data: null, manual: false, valor_snapshot: null});
  const vs = Object.fromEntries(rowsToRaw(t).raw.visits.map(v => [v.id, v]));
  assert.strictEqual(vs[U(35)].valorSnapshot, 80.5); assert.strictEqual(vs[U(36)].valorSnapshot, null); assert.ok('valorSnapshot' in vs[U(36)]);
  assert.equal('valorSnapshot' in vs[U(22)], false);                             // agendado: sem o campo
});

// ---- v18b: tipo ligado a lista ----
const CUR = hashUuid(USER + '|tipo|curativo');
test('v18b: atendimento e recorrencia apontam para o id do tipo da lista; sem tipo ou fora da lista = null', () => {
  const st = estado();
  st.visits.push({id: U(40), pacienteId: U(11), date: '2026-11-12', hora: '08:00', tipo: 'curativo', obs: '', status: 'agendado'});          // minusculo: e o mesmo tipo
  st.visits.push({id: U(41), pacienteId: U(11), date: '2026-11-13', hora: '08:00', tipo: '', obs: '', status: 'agendado'});
  st.visits.push({id: U(42), pacienteId: U(11), date: '2026-11-14', hora: '08:00', tipo: 'Tipo apagado', obs: '', status: 'agendado'});     // nome que nao esta mais na lista
  const D = desiredRows(st, USER, new Map());
  assert.equal(D.visits.get(U(21)).service_type_id, CUR); assert.equal(D.visits.get(U(40)).service_type_id, CUR);
  assert.equal(D.visits.get(U(41)).service_type_id, null); assert.equal(D.visits.get(U(42)).service_type_id, null);
  assert.equal(D.visits.get(U(42)).tipo, 'Tipo apagado');                          // o nome continua no atendimento (a tela promete: "mantem o nome")
  assert.ok([...D.visits.values()].every(r => 'service_type_id' in r) && [...D.recurrences.values()].every(r => 'service_type_id' in r));
});

test('v18b: sem lista de tipos criada (S.tipos ausente) nada e ligado, so o nome vai', () => {
  const st = estado(); delete st.tipos;
  const D = desiredRows(st, USER, new Map());
  assert.equal(D.service_types.size, 0); assert.equal(D.visits.get(U(21)).service_type_id, null); assert.equal(D.visits.get(U(21)).tipo, 'Curativo');
});

test('v18b: usa o id que o banco ja tem para o tipo', () => {
  const D = desiredRows(estado(), USER, new Map([['curativo', 'tid-do-banco']]));
  assert.ok(D.service_types.has('tid-do-banco')); assert.equal(D.visits.get(U(21)).service_type_id, 'tid-do-banco');
  assert.equal(D.recurrences.get(U(11)).service_type_id, 'tid-do-banco');
});

test('v18b: renomear mantem o MESMO id do tipo (a linha e atualizada, nao trocada) e os atendimentos continuam ligados', () => {
  const st = estado(), ids = new Map([['curativo', 'tid-do-banco']]);
  const antes = desiredRows(st, USER, ids);
  renameTipoNoEstado(st, ids, USER, 'Curativo', 'Curativo simples');
  const depois = desiredRows(st, USER, ids);
  assert.deepEqual(depois.service_types.get('tid-do-banco'), {id: 'tid-do-banco', user_id: USER, nome: 'Curativo simples'});
  assert.equal(depois.service_types.has(CUR), false);
  assert.equal(depois.visits.get(U(21)).service_type_id, 'tid-do-banco'); assert.equal(depois.visits.get(U(21)).tipo, 'Curativo simples');
  assert.equal(depois.recurrences.get(U(11)).service_type_id, 'tid-do-banco');
  assert.deepEqual([...antes.service_types.keys()], [...depois.service_types.keys()].filter(k => k === 'tid-do-banco' || antes.service_types.has(k)));   // o mesmo conjunto de ids antes e depois
  assert.equal(depois.service_types.size, antes.service_types.size);
});

test('v18b: tipo que nunca foi ao banco tambem conserva o id ao renomear', () => {
  const st = estado(), ids = new Map();
  renameTipoNoEstado(st, ids, USER, 'Curativo', 'Curativo simples');
  const D = desiredRows(st, USER, ids);
  assert.ok(D.service_types.has(CUR)); assert.equal(D.service_types.get(CUR).nome, 'Curativo simples');       // o id calculado do nome ANTIGO
  assert.equal(D.visits.get(U(21)).service_type_id, CUR);
});

test('v18b: excluir o tipo da lista desliga a ligacao mas o atendimento guarda o nome', () => {
  const st = estado(); deleteTipoNoEstado(st, 'Curativo');
  const D = desiredRows(st, USER, new Map());
  assert.equal(D.service_types.has(CUR), false); assert.equal(D.visits.get(U(21)).service_type_id, null); assert.equal(D.visits.get(U(21)).tipo, 'Curativo');
});

test('v18b: rowsToRaw: o nome vem do tipo ligado (vence o texto antigo); sem ligacao, vale o texto', () => {
  const t = resposta();
  t.serviceTypes = [{id: 't-cur', nome: 'Curativo simples'}, {id: 't-fis', nome: 'Fisio'}];
  t.visits = [
    {id: U(50), patient_id: U(11), data: '2026-11-10', hora: '08:00:00', tipo: 'Curativo', obs: '', status: 'agendado', serie_data: null, manual: false, valor_snapshot: null, service_type_id: 't-cur'},   // texto desatualizado
    {id: U(51), patient_id: U(11), data: '2026-11-11', hora: '08:00:00', tipo: 'Nome solto', obs: '', status: 'agendado', serie_data: null, manual: false, valor_snapshot: null, service_type_id: null},
    {id: U(52), patient_id: U(11), data: '2026-11-12', hora: '08:00:00', tipo: 'Antigo', obs: '', status: 'agendado', serie_data: null, manual: false, valor_snapshot: null, service_type_id: 'id-que-nao-existe'}];
  t.recurrences = [{patient_id: U(11), ativo: true, dias: [1], hora: '09:00:00', tipo: 'Antigo', inicio: '2026-11-01', fim: null, service_type_id: 't-fis'}];
  const raw = rowsToRaw(t).raw, vs = Object.fromEntries(raw.visits.map(v => [v.id, v.tipo]));
  assert.deepEqual([vs[U(50)], vs[U(51)], vs[U(52)]], ['Curativo simples', 'Nome solto', 'Antigo']);
  assert.equal(raw.patients.find(p => p.id === U(11)).rec.tipo, 'Fisio');
});
