/* Telefone brasileiro: formatar enquanto digita e conferir se está completo (src/core/telefone.js). */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {formatTel, telCompleto, telParaCampo} from '../../../site/src/core/telefone.js';

test('formata aos poucos, enquanto digita', () => {
  const passos = {'': '', '1': '(1', '11': '(11', '119': '(11) 9', '11987': '(11) 987', '119876': '(11) 9876', '1198765': '(11) 9876-5',
    '1133334444': '(11) 3333-4444', '11987654321': '(11) 98765-4321'};
  for (const [d, esperado] of Object.entries(passos)) assert.equal(formatTel(d), esperado, d);
});
test('ignora o que não é número e não passa de 11 dígitos', () => {
  assert.equal(formatTel('(11) 98765-4321'), '(11) 98765-4321');
  assert.equal(formatTel('11 9 8765 4321'), '(11) 98765-4321');
  assert.equal(formatTel('119876543219999'), '(11) 98765-4321');
  assert.equal(formatTel('abc'), '');
});
test('número colado com +55 perde o código do país', () => {
  assert.equal(formatTel('+55 (11) 98765-4321'), '(11) 98765-4321');
  assert.equal(formatTel('+55 11 3333-4444'), '(11) 3333-4444');
  assert.equal(formatTel('5511987654321'), '(11) 98765-4321');
});
test('completo = DDD + 8 ou 9 dígitos', () => {
  for (const t of ['(11) 98765-4321', '(11) 3333-4444', '11987654321', '+55 11 98765-4321']) assert.equal(telCompleto(t), true, t);
  for (const t of ['', '(11) 9876', '987654321', '(1) 2345-6789', 'ligar à tarde', null, undefined]) assert.equal(telCompleto(t), false, String(t));
});
test('telefone antigo escrito de outro jeito aparece como está; o que tem 10 ou 11 dígitos aparece formatado', () => {
  assert.equal(telParaCampo('11987654321'), '(11) 98765-4321');
  assert.equal(telParaCampo('(00) 90000-0101'), '(00) 90000-0101');
  assert.equal(telParaCampo('ligar à tarde: 9876-5432'), 'ligar à tarde: 9876-5432');
  assert.equal(telParaCampo(''), '');
  assert.equal(telParaCampo(null), '');
});
