"""Testes de navegador: contato da empresa em duas caixas (nome e telefone), contra o Supabase simulado.
Cria a conta contato.ana@teste.com. Rode com ./rodar_testes.sh."""
import json, os, urllib.request
from playwright.sync_api import sync_playwright
PORTA = int(os.environ.get('CUIDAR_PORTA_BASE', '8765')); URL = 'http://127.0.0.1:%d/' % PORTA; M = 'http://127.0.0.1:%d' % (PORTA + 1)
def mock(path): return json.loads(urllib.request.urlopen(M + path).read() or b'null')
E = 'contato.ana@teste.com'; PW = 'Senha-segura-1'
def empresas(): return mock('/__mock/rows?t=companies&email=' + E)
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
def nova_empresa(pg):
    pg.locator('[data-action="tab"][data-tab="empresas"]').click(); pg.wait_for_timeout(200); pg.locator('#fab').click(); pg.wait_for_selector('#f-company')
def abrir_empresa(pg, nome):
    pg.locator('[data-action="tab"][data-tab="empresas"]').click(); pg.wait_for_timeout(250)
    pg.locator('[data-action="open-company"]', has_text=nome).first.click(); pg.wait_for_timeout(300)
GRAVA_ANTIGA = """async () => { const s = JSON.parse(localStorage.getItem('cuidar-em-casa:sb') || sessionStorage.getItem('cuidar-em-casa:sb'));
  const r = await fetch('__M__/rest/v1/companies?on_conflict=id', {method: 'POST', headers: {apikey: 'sb_publishable_Tuay0Raxi1UIqQLi1pNrcA_hqdThXOV',
    Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates'},
    body: JSON.stringify([{id: '11111111-1111-4111-8111-111111111111', nome: 'Clinica Antiga', contato: 'ligar a tarde, falar com Jose'}])}); return r.status; }""".replace('__M__', M)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None); errs = []
    pg = b.new_context(viewport={'width': 390, 'height': 844}).new_page()
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
    pg.goto(URL); pg.wait_for_selector('#gate h1'); pg.locator('[data-action="auth-create"]').click(); pg.wait_for_selector('#f-criar')
    pg.fill('#a-nome', 'Ana Contato'); pg.fill('#a-email', E); pg.fill('#a-senha', PW); pg.fill('#a-conf', PW); pg.locator('#f-criar button[type=submit]').click(); pg.wait_for_selector('#gate', state='hidden', timeout=8000)
    pg.locator('[data-action="clear-demo"]').click(); saved(pg)

    print('A) O cadastro da empresa tem duas caixas para o contato')
    nova_empresa(pg)
    chk('caixa "Nome do contato"', pg.locator('label[for="c-con"]').inner_text() == 'Nome do contato', pg.locator('label[for="c-con"]').inner_text())
    chk('caixa "Telefone do contato" com teclado de telefone e mascara', pg.locator('#c-ctel').count() == 1 and pg.locator('#c-ctel').get_attribute('inputmode') == 'tel' and pg.locator('#c-ctel').get_attribute('data-kind') == 'tel')
    chk('o nome do contato comeca com maiuscula no teclado', pg.locator('#c-con').get_attribute('autocapitalize') == 'words')
    chk('as duas caixas ficam lado a lado, na ordem nome e telefone', pg.evaluate("(()=>{const a=document.querySelector('#c-con').getBoundingClientRect(),b=document.querySelector('#c-ctel').getBoundingClientRect();return b.top>=a.top-1})()"))

    print('B) Telefone formata enquanto digita e e conferido ao salvar')
    pg.fill('#c-nome', 'Clinica Aurora'); pg.fill('#c-con', 'Dra. Paula'); digita(pg, '#c-ctel', '11987654321')
    chk('celular digitado vira (11) 98765-4321', pg.input_value('#c-ctel') == '(11) 98765-4321', pg.input_value('#c-ctel'))
    digita(pg, '#c-ctel', '119876'); pg.locator('#f-company button[type=submit]').click(); pg.wait_for_timeout(300)
    chk('telefone incompleto e recusado com o aviso do DDD', 'DDD' in erro(pg), erro(pg))
    chk('nada foi salvo', empresas() == [])
    digita(pg, '#c-ctel', '11987654321'); pg.locator('#f-company button[type=submit]').click(); saved(pg)
    e = empresas(); chk('salvo: nome em contato, telefone formatado em contato_tel', len(e) == 1 and e[0]['contato'] == 'Dra. Paula' and e[0]['contato_tel'] == '(11) 98765-4321', e and (e[0]['contato'], e[0]['contato_tel']))

    print('C) A ficha da empresa mostra e copia nome e telefone')
    abrir_empresa(pg, 'Clinica Aurora')
    ficha = pg.locator('#sheet-root').inner_text()
    chk('a ficha mostra o contato com nome e telefone', 'Dra. Paula' in ficha and '(11) 98765-4321' in ficha, ficha[:200].replace('\n', ' | '))
    copia = pg.locator('#sheet-root [data-action="copy"]').evaluate_all("els=>els.map(e=>e.dataset.text)")
    chk('o botao de copiar leva nome e telefone', 'Dra. Paula, (11) 98765-4321' in copia, copia)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250)

    print('D) Editar: so o telefone, ou so o nome, ou nenhum dos dois')
    abrir_empresa(pg, 'Clinica Aurora'); pg.locator('#sheet-root [data-action="edit-company"]').click(); pg.wait_for_selector('#f-company')
    chk('os dois campos voltam preenchidos', pg.input_value('#c-con') == 'Dra. Paula' and pg.input_value('#c-ctel') == '(11) 98765-4321')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250); pg.reload(); pg.wait_for_selector('#gate', state='hidden', timeout=8000)
    abrir_empresa(pg, 'Clinica Aurora'); ficha = pg.locator('#sheet-root').inner_text()
    chk('depois de recarregar a pagina, o telefone continua na ficha', 'Dra. Paula' in ficha and '(11) 98765-4321' in ficha, ficha[:160].replace(chr(10), ' | '))
    pg.locator('#sheet-root [data-action="edit-company"]').click(); pg.wait_for_selector('#f-company')
    chk('e continua na caixa ao editar', pg.input_value('#c-ctel') == '(11) 98765-4321', pg.input_value('#c-ctel'))
    pg.locator('#c-ctel').fill(''); pg.locator('#f-company button[type=submit]').click(); saved(pg)
    e = empresas(); chk('telefone pode ser apagado (fica so o nome)', e[0]['contato'] == 'Dra. Paula' and e[0]['contato_tel'] == '', e and (e[0]['contato'], e[0]['contato_tel']))

    print('E) Contato antigo (nome e telefone escritos juntos, que a migracao nao separou) continua intacto')
    st = pg.evaluate(GRAVA_ANTIGA); pg.reload(); pg.wait_for_selector('#gate', state='hidden', timeout=8000)
    abrir_empresa(pg, 'Clinica Antiga'); pg.locator('#sheet-root [data-action="edit-company"]').click(); pg.wait_for_selector('#f-company')
    chk('o texto antigo aparece inteiro na caixa do nome', pg.input_value('#c-con') == 'ligar a tarde, falar com Jose' and pg.input_value('#c-ctel') == '', (pg.input_value('#c-con'), pg.input_value('#c-ctel')))
    pg.fill('#c-pag', 'Dia 10'); pg.locator('#f-company button[type=submit]').click(); saved(pg)
    a = [x for x in empresas() if x['nome'] == 'Clinica Antiga'][0]
    chk('salvar outra coisa nao mexe no contato antigo', a['contato'] == 'ligar a tarde, falar com Jose' and a['contato_tel'] == '' and a['pagamento'] == 'Dia 10', (a['contato'], a['contato_tel']))

    print('E2) Em celular estreito (320 px) o telefone mais longo cabe inteiro nas caixas')
    pg.set_viewport_size({'width': 320, 'height': 700})
    def cabe(sel): return pg.evaluate("(s)=>{const e=document.querySelector(s);return e.scrollWidth<=e.clientWidth}", sel)
    nova_empresa(pg); digita(pg, '#c-ctel', '11987654321')
    chk('empresa: telefone do contato cabe inteiro', cabe('#c-ctel') and pg.input_value('#c-ctel') == '(11) 98765-4321')
    chk('empresa: a pagina nao ganha rolagem lateral', not pg.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250)
    pg.locator('[data-action="tab"][data-tab="pacientes"]').click(); pg.wait_for_timeout(200); pg.locator('#fab').click(); pg.wait_for_selector('#f-patient')
    digita(pg, '#p-rt', '11987654321')
    chk('paciente: telefone do responsavel cabe inteiro', cabe('#p-rt') and pg.input_value('#p-rt') == '(11) 98765-4321')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250); pg.set_viewport_size({'width': 390, 'height': 844})

    print('F) Dados de exemplo mostram o contato separado')
    from_demo = pg.context.request.get(URL + 'src/app/catalog.js').text()
    chk('o catalogo de exemplo tem contatoTel', 'contatoTel:' in from_demo and "contato:'Marcos'" in from_demo)

    chk('sem erros na pagina', errs == [], errs)
    b.close()
print('Resultado: %d OK, %d falhas' % (ok[0], ok[1]))
