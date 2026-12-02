"""Testes de navegador: CEP no cadastro do paciente preenche rua e bairro (ViaCEP simulado). Cria a conta cep.ana@teste.com.
O CEP e so um auxilio: nao e guardado. Rode com ./rodar_testes.sh."""
import json, os, urllib.request
from playwright.sync_api import sync_playwright
URL = 'http://127.0.0.1:8765/'; M = 'http://127.0.0.1:8766'
def mock(path): return json.loads(urllib.request.urlopen(M + path).read() or b'null')
E = 'cep.ana@teste.com'; PW = 'Senha-segura-1'
def pacientes(): return mock('/__mock/rows?t=patients&email=' + E)
def pedidos_cep(): return [x for x in mock('/__mock/log') if x[0] == 'CEP']
ok = [0, 0]
def chk(name, cond, extra=''):
    ok[0 if cond else 1] += 1; print(('  OK   ' if cond else '  FALHA ') + name + (' ' + str(extra) if extra != '' else ''))
def saved(pg):
    for _ in range(40):
        if pg.locator('#foot').count() and pg.locator('#foot').inner_text().startswith('Dados privados'): return True
        pg.wait_for_timeout(150)
    return False
def digita(pg, sel, txt): pg.locator(sel).click(); pg.locator(sel).press_sequentially(txt, delay=15)
def msg(pg): return pg.locator('#p-cep-h').inner_text()
def novo_paciente(pg):
    pg.locator('[data-action="tab"][data-tab="pacientes"]').click(); pg.wait_for_timeout(200); pg.locator('#fab').click(); pg.wait_for_selector('#f-patient')
def cep(pg, c, espera=700): pg.locator('#p-cep').fill(''); digita(pg, '#p-cep', c); pg.wait_for_timeout(espera)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None); errs = []
    pg = b.new_context(viewport={'width': 390, 'height': 844}).new_page()
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' and '503 (Service Unavailable)' not in m.text else None)   # o 503 e o servico de CEP fora do ar, provocado de proposito
    pg.goto(URL); pg.wait_for_selector('#gate h1'); pg.locator('[data-action="auth-create"]').click(); pg.wait_for_selector('#f-criar')
    pg.fill('#a-nome', 'Ana Cep'); pg.fill('#a-email', E); pg.fill('#a-senha', PW); pg.fill('#a-conf', PW); pg.locator('#f-criar button[type=submit]').click(); pg.wait_for_selector('#gate', state='hidden', timeout=8000)
    pg.locator('[data-action="clear-demo"]').click(); saved(pg)

    print('A) A caixa de CEP fica no Endereco, antes da rua')
    novo_paciente(pg)
    chk('caixa CEP com rotulo, teclado numerico e preenchimento de CEP do navegador', pg.locator('label[for="p-cep"]').inner_text() == 'CEP' and pg.locator('#p-cep').get_attribute('inputmode') == 'numeric' and pg.locator('#p-cep').get_attribute('autocomplete') == 'postal-code')
    chk('fica acima de "Rua e numero"', pg.evaluate("document.querySelector('#p-cep').getBoundingClientRect().top < document.querySelector('#p-end').getBoundingClientRect().top"))
    chk('a dica explica o uso e que o CEP nao e guardado', 'não é guardado' in msg(pg), msg(pg))

    print('B) So busca quando o CEP esta completo')
    digita(pg, '#p-cep', '01001'); pg.wait_for_timeout(500)
    chk('5 digitos: formatado e nenhum pedido feito', pg.input_value('#p-cep') == '01001' and pedidos_cep() == [], (pg.input_value('#p-cep'), pedidos_cep()))
    digita(pg, '#p-cep', '000'); pg.wait_for_timeout(900)
    chk('8 digitos: aparece 01001-000 e UM pedido', pg.input_value('#p-cep') == '01001-000' and len(pedidos_cep()) == 1, (pg.input_value('#p-cep'), len(pedidos_cep())))
    chk('o pedido leva so o CEP, sem cookie e sem origem da pagina', pedidos_cep()[0][1] == '/ws/01001000/json/' and pedidos_cep()[0][2] == '|', pedidos_cep()[0])

    print('C) Preenche rua e bairro e leva o cursor para o numero')
    chk('rua preenchida com virgula para o numero', pg.input_value('#p-end') == 'Praça da Sé, ', repr(pg.input_value('#p-end')))
    chk('bairro preenchido', pg.input_value('#p-bai') == 'Sé', pg.input_value('#p-bai'))
    chk('a mensagem confirma a cidade e pede o numero', 'São Paulo - SP' in msg(pg) and 'número' in msg(pg), msg(pg))
    chk('o cursor esta no fim da rua', pg.evaluate("document.activeElement.id") == 'p-end')
    pg.keyboard.type('100')
    chk('digitar o numero completa o endereco', pg.input_value('#p-end') == 'Praça da Sé, 100', pg.input_value('#p-end'))

    print('D) Salvar guarda rua e bairro; o CEP nao e guardado')
    pg.fill('#p-nome', 'Paciente do CEP'); pg.locator('#f-patient button[type=submit]').click(); saved(pg)
    pc = pacientes()
    chk('paciente salvo com endereco e bairro', len(pc) == 1 and pc[0]['endereco'] == 'Praça da Sé, 100' and pc[0]['bairro'] == 'Sé', pc and (pc[0]['endereco'], pc[0]['bairro']))
    chk('nenhuma coluna de CEP no banco', len(pc) == 1 and not any('cep' in k for k in pc[0]), pc and list(pc[0].keys()))
    pg.locator('[data-action="open-patient"]').first.click(); pg.wait_for_timeout(300); pg.locator('#sheet-root [data-action="edit-patient"]').click(); pg.wait_for_selector('#f-patient')
    chk('ao editar, a caixa de CEP vem vazia e o endereco continua', pg.input_value('#p-cep') == '' and pg.input_value('#p-end') == 'Praça da Sé, 100' and 'não é guardado' in msg(pg))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250)

    print('E) Nunca apaga o que a pessoa ja digitou')
    novo_paciente(pg); pg.fill('#p-end', 'Rua Minha, 5'); cep(pg, '01310100')
    chk('a rua digitada fica como estava', pg.input_value('#p-end') == 'Rua Minha, 5', pg.input_value('#p-end'))
    chk('o bairro vazio e preenchido', pg.input_value('#p-bai') == 'Bela Vista', pg.input_value('#p-bai'))

    print('F) Trocar o CEP troca o que foi preenchido sozinho, mas nao o que a pessoa escreveu')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250); novo_paciente(pg); cep(pg, '01001000')
    pg.locator('#p-end').click(); pg.keyboard.press('End'); pg.keyboard.type('77')
    cep(pg, '01310100')
    chk('rua que a pessoa completou com o numero NAO e trocada', pg.input_value('#p-end') == 'Praça da Sé, 77', pg.input_value('#p-end'))
    chk('bairro preenchido sozinho e trocado pelo do novo CEP', pg.input_value('#p-bai') == 'Bela Vista', pg.input_value('#p-bai'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250); novo_paciente(pg); cep(pg, '01001000'); cep(pg, '01310100')
    chk('se nada foi mexido, rua e bairro seguem o novo CEP', pg.input_value('#p-end') == 'Avenida Paulista, ' and pg.input_value('#p-bai') == 'Bela Vista', (pg.input_value('#p-end'), pg.input_value('#p-bai')))

    print('G) CEP que nao existe, CEP da cidade inteira e servico fora do ar: nunca travam o cadastro')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250); novo_paciente(pg)
    cep(pg, '99999999'); chk('CEP inexistente: avisa e nao mexe nas caixas', 'não encontrado' in msg(pg) and pg.input_value('#p-end') == '' and pg.input_value('#p-bai') == '', msg(pg))
    cep(pg, '74000000'); chk('CEP da cidade inteira: avisa e pede rua e bairro', 'cidade' in msg(pg) and 'Goiânia - GO' in msg(pg) and pg.input_value('#p-end') == '', msg(pg))
    mock('/__mock/cep_fail?n=1'); cep(pg, '01001000')
    chk('servico fora do ar: avisa para preencher a mao', 'preencha' in msg(pg).lower() and pg.input_value('#p-end') == '', msg(pg))
    pg.locator('#p-nome').click(); pg.wait_for_timeout(900)
    chk('ao sair da caixa, tenta de novo e preenche', pg.input_value('#p-end') == 'Praça da Sé, ' and 'São Paulo' in msg(pg), (pg.input_value('#p-end'), msg(pg)))
    pg.fill('#p-end', 'Rua Teste, 1'); pg.fill('#p-nome', 'Paciente sem CEP'); pg.locator('#f-patient button[type=submit]').click(); saved(pg)
    chk('mesmo depois dos avisos, o paciente salva normalmente', any(x['nome'] == 'Paciente sem CEP' and x['endereco'] == 'Rua Teste, 1' for x in pacientes()))

    print('H) Resposta atrasada de um CEP antigo nao sobrescreve o CEP novo')
    novo_paciente(pg); mock('/__mock/cep_delay?cep=01001000&ms=1800')
    pg.locator('#p-cep').click(); pg.locator('#p-cep').press_sequentially('01001000', delay=10); pg.wait_for_timeout(150)
    pg.locator('#p-cep').fill(''); pg.locator('#p-cep').press_sequentially('01310100', delay=10); pg.wait_for_timeout(500)
    chk('o CEP rapido preencheu a Avenida Paulista', pg.input_value('#p-end') == 'Avenida Paulista, ', pg.input_value('#p-end'))
    pg.wait_for_timeout(2200)
    chk('quando a resposta lenta chega, nada muda (rua, bairro e mensagem seguem o CEP novo)', pg.input_value('#p-end') == 'Avenida Paulista, ' and pg.input_value('#p-bai') == 'Bela Vista' and 'Sé' not in pg.input_value('#p-bai'), (pg.input_value('#p-end'), pg.input_value('#p-bai'), msg(pg)))
    mock('/__mock/cep_delay?cep=01001000&ms=0')

    print('H2) Apagar um numero do CEP volta a dica; digitar de novo busca de novo')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250); novo_paciente(pg); cep(pg, '01001000')
    n0 = len(pedidos_cep()); chk('montado: endereco preenchido', 'Endereço preenchido' in msg(pg), msg(pg))
    pg.locator('#p-cep').click(); pg.keyboard.press('End'); pg.keyboard.press('Backspace'); pg.wait_for_timeout(300)
    chk('com um numero a menos, a mensagem volta a dica e nao busca', 'não é guardado' in msg(pg) and len(pedidos_cep()) == n0, (msg(pg), len(pedidos_cep()) - n0))
    pg.keyboard.type('0'); pg.wait_for_timeout(900)
    chk('completar de novo busca outra vez (mesmo CEP)', len(pedidos_cep()) == n0 + 1 and 'Endereço preenchido' in msg(pg), (len(pedidos_cep()) - n0, msg(pg)))

    print('I) Celular estreito (320 px)')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250); pg.set_viewport_size({'width': 320, 'height': 700}); novo_paciente(pg); cep(pg, '01001000')
    chk('o CEP completo cabe inteiro na caixa e a pagina nao ganha rolagem lateral', pg.evaluate("(()=>{const e=document.querySelector('#p-cep');return e.scrollWidth<=e.clientWidth && document.documentElement.scrollWidth<=document.documentElement.clientWidth})()"))
    pg.set_viewport_size({'width': 390, 'height': 844})

    chk('sem erros na pagina', errs == [], errs)
    b.close()
print('Resultado: %d OK, %d falhas' % (ok[0], ok[1]))
