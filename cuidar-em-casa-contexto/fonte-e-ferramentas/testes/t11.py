"""Testes de navegador: caixas de preenchimento adequadas ao tipo de dado (telefone formatado, dinheiro com centavos,
nomes com maiuscula no teclado). Cria a conta campos.ana@teste.com. Rode com ./rodar_testes.sh."""
import json, os, urllib.request
from playwright.sync_api import sync_playwright
PORTA = int(os.environ.get('CUIDAR_PORTA_BASE', '8765')); URL = 'http://127.0.0.1:%d/' % PORTA; M = 'http://127.0.0.1:%d' % (PORTA + 1)
def mock(path): return json.loads(urllib.request.urlopen(M + path).read() or b'null')
E = 'campos.ana@teste.com'; PW = 'Senha-segura-1'
def pacientes(): return mock('/__mock/rows?t=patients&email=' + E)
ok = [0, 0]
def chk(name, cond, extra=''):
    ok[0 if cond else 1] += 1; print(('  OK   ' if cond else '  FALHA ') + name + (' ' + str(extra) if extra != '' else ''))
def saved(pg):
    for _ in range(40):
        if pg.locator('#foot').count() and pg.locator('#foot').inner_text().startswith('Dados privados'): return True
        pg.wait_for_timeout(150)
    return False
def erro(pg): return pg.locator('#f-err').inner_text() if pg.locator('#f-err').count() else ''
def digita(pg, sel, txt): pg.locator(sel).fill(''); pg.locator(sel).click(); pg.locator(sel).press_sequentially(txt, delay=10)
GRAVA_TEL_ANTIGO = """async (id) => { const s = JSON.parse(localStorage.getItem('cuidar-em-casa:sb') || sessionStorage.getItem('cuidar-em-casa:sb'));
  const r = await fetch('__M__/rest/v1/patients?on_conflict=id', {method: 'POST', headers: {apikey: 'sb_publishable_Tuay0Raxi1UIqQLi1pNrcA_hqdThXOV',
    Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates'},
    body: JSON.stringify([{id: id, nome: 'Helena Campos', tel: 'ligar a tarde: 9876-5432'}])}); return r.status; }""".replace('__M__', M)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None); errs = []
    pg = b.new_context(viewport={'width': 390, 'height': 844}).new_page()
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
    pg.goto(URL); pg.wait_for_selector('#gate h1'); pg.locator('[data-action="auth-create"]').click(); pg.wait_for_selector('#f-criar')
    chk('nome no cadastro da conta: teclado comeca com maiuscula', pg.locator('#a-nome').get_attribute('autocapitalize') == 'words')
    pg.fill('#a-nome', 'Ana Campos'); pg.fill('#a-email', E); pg.fill('#a-senha', PW); pg.fill('#a-conf', PW); pg.locator('#f-criar button[type=submit]').click(); pg.wait_for_selector('#gate', state='hidden', timeout=8000)
    pg.locator('[data-action="clear-demo"]').click(); saved(pg)

    print('A) Paciente: telefone formata enquanto digita')
    pg.locator('[data-action="tab"][data-tab="pacientes"]').click(); pg.wait_for_timeout(200); pg.locator('#fab').click(); pg.wait_for_selector('#f-patient')
    digita(pg, '#p-tel', '11987654321'); chk('celular digitado vira (11) 98765-4321', pg.input_value('#p-tel') == '(11) 98765-4321', pg.input_value('#p-tel'))
    digita(pg, '#p-rt', '1133334444'); chk('fixo digitado vira (11) 3333-4444', pg.input_value('#p-rt') == '(11) 3333-4444', pg.input_value('#p-rt'))
    pg.locator('#p-rt').fill(''); pg.locator('#p-rt').click(); pg.keyboard.insert_text('+55 21 99876-5432'); pg.wait_for_timeout(100)
    chk('numero colado com +55 vira (21) 99876-5432', pg.input_value('#p-rt') == '(21) 99876-5432', pg.input_value('#p-rt'))
    chk('teclado de telefone nos dois campos', pg.locator('#p-tel').get_attribute('inputmode') == 'tel' and pg.locator('#p-rt').get_attribute('inputmode') == 'tel')
    for sel in ('#p-nome', '#p-rn', '#p-bai', '#p-end'): chk('%s: teclado comeca com maiuscula' % sel, pg.locator(sel).get_attribute('autocapitalize') == 'words')

    print('B) Dinheiro: ao sair do campo, fica com centavos')
    pg.fill('#p-val', '150'); pg.locator('#p-nome').click(); chk('150 vira 150,00', pg.input_value('#p-val') == '150,00', pg.input_value('#p-val'))
    pg.fill('#p-val', '99,5'); pg.locator('#p-nome').click(); chk('99,5 vira 99,50', pg.input_value('#p-val') == '99,50', pg.input_value('#p-val'))
    pg.fill('#p-val', 'abc'); pg.locator('#p-nome').click(); chk('valor invalido fica como digitado (o aviso vem ao salvar)', pg.input_value('#p-val') == 'abc')
    pg.fill('#p-val', '150,00')

    print('C) Telefone incompleto e recusado ao salvar')
    pg.fill('#p-nome', 'Helena Campos'); digita(pg, '#p-tel', '119876')
    pg.locator('#f-patient button[type=submit]').click(); pg.wait_for_timeout(300)
    chk('avisa que falta o numero completo com DDD', 'DDD' in erro(pg), erro(pg))
    chk('nada foi salvo', pacientes() == [])
    digita(pg, '#p-tel', '11987654321'); pg.locator('#f-patient button[type=submit]').click(); saved(pg)
    pc = pacientes(); chk('salvo com telefones formatados e valor', len(pc) == 1 and pc[0]['tel'] == '(11) 98765-4321' and pc[0]['resp_tel'] == '(21) 99876-5432' and pc[0]['valor'] == 150.0, pc and (pc[0]['tel'], pc[0]['resp_tel'], pc[0]['valor']))

    print('D) Telefone antigo escrito de outro jeito nao trava o cadastro')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    st = pg.evaluate(GRAVA_TEL_ANTIGO, pc[0]['id'])
    chk('montado: telefone antigo gravado direto no banco', pacientes()[0]['tel'] == 'ligar a tarde: 9876-5432', st)
    pg.reload(); pg.wait_for_selector('#gate', state='hidden', timeout=8000); pg.locator('[data-action="tab"][data-tab="pacientes"]').click(); pg.wait_for_timeout(300)
    pg.locator('[data-action="open-patient"]').first.click(); pg.wait_for_timeout(300); pg.locator('#sheet-root [data-action="edit-patient"]').click(); pg.wait_for_selector('#f-patient')
    chk('o telefone antigo aparece como estava', pg.input_value('#p-tel') == 'ligar a tarde: 9876-5432', pg.input_value('#p-tel'))
    pg.fill('#p-bai', 'Centro'); pg.locator('#f-patient button[type=submit]').click(); saved(pg)
    pc = pacientes(); chk('salvar outra coisa nao trava por causa dele', pc[0]['bairro'] == 'Centro' and pc[0]['tel'] == 'ligar a tarde: 9876-5432', pc and (pc[0]['bairro'], pc[0]['tel'], erro(pg)))

    print('E) Empresa e Perfil')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.locator('[data-action="tab"][data-tab="empresas"]').click(); pg.wait_for_timeout(200); pg.locator('#fab').click(); pg.wait_for_selector('#f-company')
    chk('nome da empresa: teclado comeca com maiuscula', pg.locator('#c-nome').get_attribute('autocapitalize') == 'words')
    pg.fill('#c-val', '180'); pg.locator('#c-nome').click(); chk('valor padrao 180 vira 180,00', pg.input_value('#c-val') == '180,00', pg.input_value('#c-val'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.locator('[data-action="open-menu"]').click(); pg.wait_for_timeout(250); pg.locator('[data-go="perfil"]').click(); pg.wait_for_selector('#f-perfil')
    digita(pg, '#pf-tel', '31988887777'); chk('telefone do perfil formata', pg.input_value('#pf-tel') == '(31) 98888-7777', pg.input_value('#pf-tel'))
    chk('registro profissional: teclado em maiusculas', pg.locator('#pf-reg').get_attribute('autocapitalize') == 'characters')
    for sel in ('#pf-nome', '#pf-cid'): chk('%s: teclado comeca com maiuscula' % sel, pg.locator(sel).get_attribute('autocapitalize') == 'words')
    digita(pg, '#pf-tel', '3198'); pg.locator('#f-perfil button[type=submit]').click(); pg.wait_for_timeout(300)
    chk('telefone do perfil incompleto e recusado', 'DDD' in erro(pg), erro(pg))

    chk('sem erros na pagina', errs == [], errs)
    b.close()
print('Resultado: %d OK, %d falhas' % (ok[0], ok[1]))
