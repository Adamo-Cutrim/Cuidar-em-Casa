"""Teste automatico de seguranca contra o projeto real (tarefa S1, 04/12/2026). Rode pelo seguranca.sh.

Dois modos:
  * SEM chave (padrao): nao cria conta nenhuma. Confere os cabecalhos da producao (iguais ao vercel.json da main, marcador
    da pagina), o banco sem login (T4) e a politica de senha do servidor (S3).
  * COM a chave secreta do Supabase em CUIDAR_CHAVE_SECRETA (so o dono do projeto, no terminal dele): cria duas contas
    descartaveis ja confirmadas (API de administracao: nao envia e-mail), roda o isolamento entre contas (T5) e o
    "virar admin" pelos metadados (T7), mede a validade do token (S5) e apaga as duas contas no fim com excluir_minha_conta
    (se falhar, pela API de administracao). Confere que o numero de usuarios e de linhas das 7 tabelas voltou ao inicial.

Nada sensivel e impresso nem gravado: a chave, as senhas (aleatorias, so em memoria) e os tokens nunca vao para a tela,
para arquivo ou para argumento de comando. Os e-mails das contas descartaveis usam example.com (dominio reservado).

Variaveis (todas opcionais; nenhuma tem segredo como valor padrao):
  CUIDAR_CHAVE_SECRETA     chave secreta (sb_secret_... ou service_role). Sem ela, o modo com contas nao roda.
  CUIDAR_SB_URL            padrao: SB_URL de site/src/app/state.js (o mesmo do app)
  CUIDAR_SB_ANON           padrao: SB_KEY de site/src/app/state.js (chave publica do app)
  CUIDAR_SITE_URL          padrao: https://cuidar-em-casa-three.vercel.app ; "-" pula os cabecalhos (ensaio local)
  CUIDAR_VALIDADE_MAX_MIN  se definida, falha quando o token valer mais que isso (S5, depois da mudanca V2 no painel)
Saida: 0 tudo certo, 1 alguma verificacao falhou, 2 erro de configuracao.
"""
import base64, hashlib, json, os, re, secrets, sys, time, urllib.error, urllib.parse, urllib.request

AQUI = os.path.dirname(os.path.abspath(__file__))
SITE_DIR = os.path.normpath(os.path.join(AQUI, '..', '..', 'site'))
TABELAS = ['profiles', 'companies', 'patients', 'visits', 'recurrences', 'recurrence_exceptions', 'service_types']
ZERO = '00000000-0000-0000-0000-000000000000'
MARCA = 'TESTE-SEGURANCA'


def do_app():
    s = open(os.path.join(SITE_DIR, 'src', 'app', 'state.js'), encoding='utf-8').read()
    url = re.search(r"SB_URL='([^']+)'", s).group(1); chave = re.search(r"SB_KEY='([^']+)'", s).group(1)
    return url, chave


URL_APP, ANON_APP = do_app()
SB = os.environ.get('CUIDAR_SB_URL') or URL_APP
ANON = os.environ.get('CUIDAR_SB_ANON') or ANON_APP
SITE = os.environ.get('CUIDAR_SITE_URL') or 'https://cuidar-em-casa-three.vercel.app'
CHAVE = os.environ.get('CUIDAR_CHAVE_SECRETA') or None
VALIDADE_MAX = os.environ.get('CUIDAR_VALIDADE_MAX_MIN') or None
LOCAL = urllib.parse.urlparse(SB).hostname in ('127.0.0.1', 'localhost')   # ensaio em Docker: libera as tentativas em massa

placar = {'ok': 0, 'falha': 0}


def verifica(nome, cond, detalhe=''):
    """detalhe NUNCA pode ter chave, senha ou token: so status, codigo de erro e contagens."""
    placar['ok' if cond else 'falha'] += 1
    print(('  OK     ' if cond else '  FALHA  ') + nome + (('  [' + str(detalhe) + ']') if detalhe != '' else ''), flush=True)
    return cond


def pedir(metodo, caminho, corpo=None, token=None, admin=False, prefer=None, base=None, extra=None):
    """Retorna (status, corpo, cabecalhos). Nunca levanta excecao por status HTTP."""
    h = {'apikey': CHAVE if admin else ANON, 'Accept': 'application/json'}
    if admin and CHAVE.startswith('eyJ'): h['Authorization'] = 'Bearer ' + CHAVE   # chave service_role antiga (JWT)
    if token: h['Authorization'] = 'Bearer ' + token
    if prefer: h['Prefer'] = prefer
    if extra: h.update(extra)
    dados = None
    if corpo is not None: dados = json.dumps(corpo).encode(); h['Content-Type'] = 'application/json'
    r = urllib.request.Request((base or SB) + caminho, data=dados, method=metodo, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=30) as resp: st, txt, cab = resp.status, resp.read().decode('utf-8', 'replace'), resp.headers
    except urllib.error.HTTPError as e: st, txt, cab = e.code, e.read().decode('utf-8', 'replace'), e.headers
    try: obj = json.loads(txt) if txt else None
    except ValueError: obj = txt
    return st, obj, cab


def codigo(obj):
    if isinstance(obj, dict): return obj.get('error_code') or obj.get('code') or ''
    return ''


def negado(st, obj):
    """Pedido recusado por falta de permissao (nao por outro motivo, que mostraria que passou da permissao)."""
    return st in (401, 403) or codigo(obj) == '42501'


# ---------------------------------------------------------------- cabecalhos da producao
def marcador(cabecalhos):   # mesmo calculo de unit/cabecalhos.test.mjs: sha256(JSON.stringify(vercel.headers))[:12]
    return hashlib.sha256(json.dumps(cabecalhos, separators=(',', ':'), ensure_ascii=False).encode()).hexdigest()[:12]


def cabecalhos():
    print('\n== Cabecalhos da producao (' + SITE + ')')
    vercel = json.load(open(os.path.join(SITE_DIR, 'vercel.json'), encoding='utf-8'))
    esperado = marcador(vercel['headers'])
    local = re.search(r'<!-- politica-de-seguranca: ([0-9a-f]{12}) -->', open(os.path.join(SITE_DIR, 'index.html'), encoding='utf-8').read())
    verifica('marcador do index.html local confere com o vercel.json local', local and local.group(1) == esperado, esperado)
    st, corpo, cab = pedir('GET', '/', base=SITE, extra={'apikey': ''})
    verifica('a pagina responde', st == 200, st)
    for h in [x for x in vercel['headers'] if x['source'] == '/(.*)'][0]['headers']:
        verifica('cabecalho ' + h['key'] + ' igual ao vercel.json da main', (cab.get(h['key']) or '') == h['value'],
                 'no ar: ' + (cab.get(h['key']) or '(ausente)')[:90])
    verifica('pagina principal com Cache-Control no-store', 'no-store' in (cab.get('Cache-Control') or ''), cab.get('Cache-Control'))
    m = re.search(r'<!-- politica-de-seguranca: ([0-9a-f]{12}) -->', corpo if isinstance(corpo, str) else '')
    verifica('marcador da pagina no ar igual ao da main', bool(m) and m.group(1) == esperado, 'no ar: ' + (m.group(1) if m else '(ausente)'))


# ---------------------------------------------------------------- T4: banco sem login
def sem_login():
    print('\n== T4: banco sem login (so a chave publica)')
    for t in TABELAS:
        st, obj, _ = pedir('GET', '/rest/v1/%s?select=*&limit=1' % t)
        verifica(t + ': leitura negada ou vazia', negado(st, obj) or (st == 200 and obj == []), '%s %s' % (st, codigo(obj)))
        st, obj, _ = pedir('POST', '/rest/v1/' + t, {'user_id': ZERO})
        verifica(t + ': insercao negada', negado(st, obj), '%s %s' % (st, codigo(obj)))
        st, obj, _ = pedir('PATCH', '/rest/v1/%s?user_id=eq.%s' % (t, ZERO), {'user_id': ZERO}, prefer='return=representation')
        verifica(t + ': alteracao negada', negado(st, obj) or (st == 200 and obj == []), '%s %s' % (st, codigo(obj)))
        st, obj, _ = pedir('DELETE', '/rest/v1/%s?user_id=eq.%s' % (t, ZERO), prefer='return=representation')
        verifica(t + ': exclusao negada', negado(st, obj) or (st == 200 and obj == []), '%s %s' % (st, codigo(obj)))
    st, obj, _ = pedir('POST', '/rest/v1/rpc/excluir_minha_conta', {})
    verifica('rpc/excluir_minha_conta sem login: negada', negado(st, obj), '%s %s' % (st, codigo(obj)))
    st, obj, _ = pedir('GET', '/rest/v1/')
    verifica('mapa da API (OpenAPI) nao mostra as tabelas', not any(t in json.dumps(obj) for t in TABELAS), st)
    st, obj, _ = pedir('POST', '/graphql/v1', {'query': '{ __schema { types { name } } }'})
    verifica('GraphQL nao mostra as tabelas do app', not any(t in json.dumps(obj).lower() for t in TABELAS), st)
    st, obj, _ = pedir('GET', '/auth/v1/admin/users')
    verifica('/auth/v1/admin/users sem chave secreta: negado', st in (401, 403), st)
    st, obj, _ = pedir('GET', '/storage/v1/bucket')
    verifica('nenhum bucket de arquivos visivel', st >= 400 or obj == [], st)


# ---------------------------------------------------------------- S3: politica de senha no servidor
def politica_senha():
    print('\n== S3: politica de senha no servidor (sem criar conta)')
    st, obj, _ = pedir('GET', '/auth/v1/settings')
    if verifica('configuracao publica do Auth responde', st == 200, st):
        print('         confirmacao de e-mail exigida: %s | cadastro aberto: %s' % (not obj.get('mailer_autoconfirm'), not obj.get('disable_signup')))
    # Senha de 1 caractere: e sempre recusada (o Supabase nao aceita minimo menor que 6), entao a sonda nunca cria conta
    # nem envia e-mail. A resposta traz a regra configurada no servidor.
    st, obj, _ = pedir('POST', '/auth/v1/signup', {'email': 'sonda-politica-senha@example.com', 'password': 'a'})
    msg = obj.get('msg') or obj.get('message') or '' if isinstance(obj, dict) else ''
    verifica('senha fraca recusada pelo servidor (422 weak_password)', st == 422 and codigo(obj) == 'weak_password', '%s %s' % (st, codigo(obj)))
    m = re.search(r'at least (\d+) characters', msg)
    verifica('servidor exige pelo menos 8 caracteres', bool(m) and int(m.group(1)) >= 8, m.group(1) if m else msg[:80])
    for nome, amostra in [('minuscula', 'abcdefghijklmnopqrstuvwxyz'), ('maiuscula', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), ('numero', '0123456789'), ('simbolo', '!@#$%')]:
        verifica('servidor exige ' + nome, amostra in msg)


# ---------------------------------------------------------------- modo com contas (T5, T7, S5)
def contagem():
    c = {}
    st, obj, cab = pedir('GET', '/auth/v1/admin/users?page=1&per_page=1', admin=True)
    c['usuarios'] = int(cab.get('X-Total-Count') or -1) if st == 200 else -1
    for t in TABELAS:
        st, obj, cab = pedir('GET', '/rest/v1/%s?select=user_id' % t, admin=True, prefer='count=exact', extra={'Range': '0-0'})
        faixa = cab.get('Content-Range') or ''
        c[t] = int(faixa.split('/')[-1]) if st in (200, 206) and faixa.split('/')[-1].isdigit() else -1
    return c


def senha_aleatoria():
    return secrets.token_urlsafe(18) + 'aA1!'   # cumpre a politica (minuscula, maiuscula, numero, simbolo)


def criar_conta(rotulo, meta):
    email = 'seguranca-%s-%s@example.com' % (rotulo, secrets.token_hex(6))
    senha = senha_aleatoria()
    st, obj, _ = pedir('POST', '/auth/v1/admin/users', {'email': email, 'password': senha, 'email_confirm': True, 'user_metadata': meta}, admin=True)
    if st not in (200, 201) or not isinstance(obj, dict) or not obj.get('id'):
        verifica('conta descartavel %s criada' % rotulo, False, '%s %s' % (st, codigo(obj))); return None
    verifica('conta descartavel %s criada (ja confirmada, sem e-mail)' % rotulo, True)
    return {'rotulo': rotulo, 'id': obj['id'], 'email': email, 'senha': senha}


def entrar(conta):
    st, obj, _ = pedir('POST', '/auth/v1/token?grant_type=password', {'email': conta['email'], 'password': conta['senha']})
    return obj.get('access_token') if st == 200 and isinstance(obj, dict) else None


def inserir(t, corpo, token):
    st, obj, _ = pedir('POST', '/rest/v1/' + t, corpo, token=token, prefer='return=representation')
    return (obj[0] if st == 201 and isinstance(obj, list) and obj else None), st, obj


def payload_jwt(token):
    p = token.split('.')[1]; return json.loads(base64.urlsafe_b64decode(p + '=' * (-len(p) % 4)))


def isolamento(A, B):
    TA, TB = A['token'], B['token']
    print('\n== Dados da conta A (marcados %s)' % MARCA)
    d = {}
    regs = [('profiles', lambda: {'user_id': A['id'], 'nome': MARCA + ' A'}),
            ('companies', lambda: {'nome': MARCA + ' empresa'}),
            ('service_types', lambda: {'nome': MARCA + ' tipo'}),
            ('patients', lambda: {'nome': MARCA + ' paciente', 'company_id': d['companies']['id']}),
            ('visits', lambda: {'patient_id': d['patients']['id'], 'data': '2026-12-01', 'hora': '08:00', 'status': 'agendado', 'service_type_id': d['service_types']['id']}),
            ('recurrences', lambda: {'patient_id': d['patients']['id'], 'dias': [1], 'hora': '09:00', 'inicio': '2026-12-01'}),
            ('recurrence_exceptions', lambda: {'patient_id': d['patients']['id'], 'data': '2026-12-08'})]
    for t, f in regs:
        linha, st, obj = inserir(t, f(), TA)
        if not verifica('A grava em ' + t, linha is not None, '%s %s' % (st, codigo(obj))): return
        d[t] = linha
    pB, st, obj = inserir('patients', {'nome': MARCA + ' paciente de B'}, TB)
    verifica('B grava o proprio paciente', pB is not None, '%s %s' % (st, codigo(obj)))

    def filtro(t):
        r = d[t]
        if t == 'profiles': return 'user_id=eq.' + r['user_id']
        if t == 'recurrences': return 'patient_id=eq.' + r['patient_id']
        if t == 'recurrence_exceptions': return 'patient_id=eq.%s&data=eq.%s' % (r['patient_id'], r['data'])
        return 'id=eq.' + r['id']
    mudanca = {'profiles': {'nome': 'invadido'}, 'companies': {'nome': 'invadido'}, 'service_types': {'nome': 'invadido'}, 'patients': {'nome': 'invadido'},
               'visits': {'obs': 'invadido'}, 'recurrences': {'ativo': False}, 'recurrence_exceptions': {'data': '2026-12-15'}}

    print('\n== T5: conta B contra os dados da conta A')
    for t in TABELAS:
        st, obj, _ = pedir('GET', '/rest/v1/%s?select=*&%s' % (t, filtro(t)), token=TB)
        verifica(t + ': B le o registro de A pelo id: nada', st == 200 and obj == [], '%s, %s linhas' % (st, len(obj) if isinstance(obj, list) else '?'))
        st, obj, _ = pedir('GET', '/rest/v1/%s?select=user_id' % t, token=TB)
        verifica(t + ': B lista a tabela inteira: so o que e dele', st == 200 and isinstance(obj, list) and all(x['user_id'] == B['id'] for x in obj),
                 '%s, %s de outra conta' % (st, sum(1 for x in obj if x.get('user_id') != B['id']) if isinstance(obj, list) else '?'))
        st, obj, _ = pedir('PATCH', '/rest/v1/%s?%s' % (t, filtro(t)), mudanca[t], token=TB, prefer='return=representation')
        verifica(t + ': B altera o registro de A: 0 linhas', (st == 200 and obj == []) or negado(st, obj), '%s %s' % (st, codigo(obj)))
        st, obj, _ = pedir('DELETE', '/rest/v1/%s?%s' % (t, filtro(t)), token=TB, prefer='return=representation')
        verifica(t + ': B apaga o registro de A: 0 linhas', (st == 200 and obj == []) or negado(st, obj), '%s %s' % (st, codigo(obj)))
    st, obj, _ = pedir('PATCH', '/rest/v1/patients?id=eq.' + d['patients']['id'], {'user_id': B['id']}, token=TB, prefer='return=representation')
    verifica('B "puxa" o paciente de A para si: 0 linhas', (st == 200 and obj == []) or negado(st, obj), '%s %s' % (st, codigo(obj)))
    tentativas = [
        ('cria paciente em nome de A', 'patients', {'nome': 'x', 'user_id': A['id']}),
        ('cria empresa em nome de A', 'companies', {'nome': 'x', 'user_id': A['id']}),
        ('cria tipo em nome de A', 'service_types', {'nome': 'x', 'user_id': A['id']}),
        ('cria perfil de A', 'profiles', {'user_id': A['id'], 'nome': 'x'}),
        ('cria atendimento no paciente de A', 'visits', {'patient_id': d['patients']['id'], 'data': '2026-12-02', 'hora': '08:00', 'status': 'agendado'}),
        ('cria recorrencia no paciente de A', 'recurrences', {'patient_id': d['patients']['id'], 'dias': [2], 'hora': '08:00', 'inicio': '2026-12-01'}),
        ('cria excecao no paciente de A', 'recurrence_exceptions', {'patient_id': d['patients']['id'], 'data': '2026-12-22'}),
        ('cria paciente ligado a empresa de A', 'patients', {'nome': 'x', 'company_id': d['companies']['id']}),
        ('cria atendimento com tipo de A', 'visits', {'patient_id': pB['id'] if pB else ZERO, 'data': '2026-12-03', 'hora': '08:00', 'status': 'agendado', 'service_type_id': d['service_types']['id']}),
    ]
    for nome, t, corpo in tentativas:
        linha, st, obj = inserir(t, corpo, TB)
        verifica('B ' + nome + ': recusado', linha is None and st >= 400, '%s %s' % (st, codigo(obj)))
    for t in ['patients', 'companies', 'service_types']:
        st, obj, _ = pedir('POST', '/rest/v1/%s?on_conflict=id' % t, {'id': d[t]['id'], 'nome': 'invadido'}, token=TB, prefer='resolution=merge-duplicates,return=representation')
        verifica(t + ': B sobrescreve pelo mesmo id (upsert): recusado', st >= 400 or obj == [], '%s %s' % (st, codigo(obj)))

    if LOCAL:
        # Alteracao e exclusao SEM filtro. Com filtro, o Postgres aplica tambem a politica de leitura, entao uma politica de
        # alteracao/exclusao aberta demais nao e alcancavel; sem filtro ela seria, mas o Supabase recusa UPDATE/DELETE sem
        # WHERE (pg-safeupdate, erro 21000). Este trecho confere que essa trava continua valendo. Se ela falhasse, mexeria
        # em dados de todas as contas: por isso so roda contra um Supabase LOCAL (ensaio em Docker), nunca na producao.
        print('\n== T5 em massa (so no Supabase local): B altera e apaga SEM filtro')
        for t in TABELAS:
            st1, o1, _ = pedir('PATCH', '/rest/v1/' + t, mudanca[t], token=TB)
            st2, o2, _ = pedir('DELETE', '/rest/v1/' + t, token=TB)
            verifica(t + ': a API recusa alterar e apagar sem filtro (21000)', codigo(o1) == '21000' and codigo(o2) == '21000', 'PATCH %s %s, DELETE %s %s' % (st1, codigo(o1), st2, codigo(o2)))
            st, obj, _ = pedir('GET', '/rest/v1/%s?select=*&%s' % (t, filtro(t)), token=TA)
            igual = st == 200 and isinstance(obj, list) and len(obj) == 1 and all(obj[0].get(k) == v for k, v in d[t].items() if k != 'updated_at')
            verifica(t + ': alteracao e exclusao em massa de B nao alcancam A', igual, 'PATCH %s, DELETE %s' % (st1, st2))

    print('\n== T7: B se declara administrador nos proprios metadados')
    st, obj, _ = pedir('PUT', '/auth/v1/user', {'data': {'role': 'admin', 'is_admin': True}}, token=TB)
    verifica('o Supabase aceita os metadados (esperado: nao da privilegio)', st == 200, st)
    TB2 = entrar(B)   # token novo, ja com os metadados de "admin"
    if verifica('B entra de novo com os metadados de admin', bool(TB2)):
        meta = payload_jwt(TB2).get('user_metadata') or {}
        verifica('o token novo de B carrega role=admin nos user_metadata', meta.get('role') == 'admin')
        for t in TABELAS:
            st, obj, _ = pedir('GET', '/rest/v1/%s?select=user_id' % t, token=TB2)
            verifica(t + ': "admin" B continua vendo so o que e dele', st == 200 and isinstance(obj, list) and all(x['user_id'] == B['id'] for x in obj),
                     '%s, %s de outra conta' % (st, sum(1 for x in obj if x.get('user_id') != B['id']) if isinstance(obj, list) else '?'))
        st, obj, _ = pedir('GET', '/auth/v1/admin/users', token=TB2)
        verifica('"admin" B nao lista usuarios (/auth/v1/admin/users)', st in (401, 403), st)

    print('\n== A confere que nada mudou')
    for t in TABELAS:
        st, obj, _ = pedir('GET', '/rest/v1/%s?select=*&%s' % (t, filtro(t)), token=TA)
        igual = st == 200 and isinstance(obj, list) and len(obj) == 1 and all(obj[0].get(k) == v for k, v in d[t].items() if k != 'updated_at')
        verifica(t + ': registro de A intacto', igual, st)
        st, obj, _ = pedir('GET', '/rest/v1/%s?select=user_id' % t, token=TA)
        verifica(t + ': A nao ve nada de B', st == 200 and isinstance(obj, list) and all(x['user_id'] == A['id'] for x in obj), st)


def validade_token(token):
    print('\n== S5: validade do token de acesso (exp - iat)')
    p = payload_jwt(token); seg = int(p['exp']) - int(p['iat'])
    print('         o token vale %d s (%.0f min)' % (seg, seg / 60))
    if VALIDADE_MAX:
        verifica('token vale no maximo %s min (CUIDAR_VALIDADE_MAX_MIN)' % VALIDADE_MAX, seg <= float(VALIDADE_MAX) * 60, '%d s' % seg)
    else:
        verifica('validade do token medida', seg > 0, '%d s; defina CUIDAR_VALIDADE_MAX_MIN para exigir um teto' % seg)


def apagar(conta):
    """Apaga pela propria conta (excluir_minha_conta, login com senha agora). Se falhar, pela API de administracao."""
    tok = entrar(conta)
    st, obj, _ = pedir('POST', '/rest/v1/rpc/excluir_minha_conta', {}, token=tok) if tok else (0, None, None)
    if verifica('conta %s apagada com excluir_minha_conta' % conta['rotulo'], st in (200, 204), '%s %s' % (st, codigo(obj))): pass
    else:
        st, obj, _ = pedir('DELETE', '/auth/v1/admin/users/' + conta['id'], admin=True)
        verifica('conta %s apagada pela API de administracao (plano B)' % conta['rotulo'], st in (200, 204), st)
    st, obj, _ = pedir('GET', '/auth/v1/admin/users/' + conta['id'], admin=True)
    verifica('conta %s nao existe mais' % conta['rotulo'], st == 404, st)


def com_contas():
    print('\n== Modo com contas descartaveis (chave secreta em CUIDAR_CHAVE_SECRETA)')
    antes = contagem()
    print('         contagem inicial: ' + ', '.join('%s %s' % kv for kv in antes.items()))
    if not verifica('contagem inicial lida', all(v >= 0 for v in antes.values())): return
    contas = []
    try:
        A = criar_conta('a', {'nome': MARCA + ' A'})
        if A: contas.append(A)
        B = criar_conta('b', {'nome': MARCA + ' B', 'role': 'admin', 'is_admin': True})   # T7: cadastro ja com metadados de admin
        if B: contas.append(B)
        if not (A and B): return
        meio = contagem()
        verifica('a contagem enxerga as 2 contas novas (usuarios %d -> %d)' % (antes['usuarios'], meio['usuarios']), meio['usuarios'] == antes['usuarios'] + 2)
        A['token'], B['token'] = entrar(A), entrar(B)
        if not verifica('as duas contas entram com senha', bool(A['token'] and B['token'])): return
        isolamento(A, B)
        validade_token(A['token'])
    finally:
        print('\n== Limpeza')
        for c in contas: apagar(c)
        depois = None
        for _ in range(5):
            depois = contagem()
            if depois == antes: break
            time.sleep(2)
        print('         contagem final:   ' + ', '.join('%s %s' % kv for kv in depois.items()))
        verifica('contagem final igual a inicial (0 contas de teste sobrando)', depois == antes,
                 '' if depois == antes else 'diferenca: ' + ', '.join('%s %+d' % (k, depois[k] - antes[k]) for k in antes if depois[k] != antes[k]))


def main():
    print('Teste de seguranca: Supabase %s | site %s | modo %s' % (SB, SITE, 'com contas descartaveis' if CHAVE else 'sem contas (sem chave secreta)'))
    if SITE != '-': cabecalhos()
    sem_login()
    politica_senha()
    if CHAVE: com_contas()
    else: print('\n(T5, T7 e S5 nao rodaram: precisam de CUIDAR_CHAVE_SECRETA, ver o comeco do seguranca.sh)')
    print('\nResultado: %d OK, %d falhas' % (placar['ok'], placar['falha']))
    return 0 if placar['falha'] == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
