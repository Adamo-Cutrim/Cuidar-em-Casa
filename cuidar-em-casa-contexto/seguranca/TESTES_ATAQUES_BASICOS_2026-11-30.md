# Testes de ataques básicos: Cuidar em Casa

Data: 30/11/2026. Origem: vídeo curto (≈30 s, em inglês) com 14 ataques que "qualquer um" tenta em um app feito às pressas. Transcrição feita localmente (faster-whisper) e conferida com os quadros do vídeo. Roteiro executado em 30/11/2026 (resultados logo abaixo).

## Resultado da execução (30/11/2026, projeto `cuidar-em-casa-teste` e site em produção na Vercel)

Contas usadas: A = conta de teste "vítima" (de uma pessoa que autorizou o teste), B = conta de teste "atacante" (do dono do projeto). Login feito pelo usuário num script local (senhas não passaram pelo chat). Os ataques só miraram registros criados para o teste (marcados `TESTE-SEGURANCA`); dados reais não foram tocados. Depois: registros apagados, metadados de B devolvidos ao original, contagens conferidas por SQL iguais às de antes (A: 1 paciente, 0 empresas, 0 atendimentos, 8 tipos; B: 2, 1, 1, 8), sessões do teste encerradas e arquivo de tokens apagado.

| Teste | Resultado | Detalhe |
|---|---|---|
| T1 caminhos escondidos | Passou | `/admin`, `/.env`, `/.env.local`, `/.git/*`, `/vercel.json`, `/package.json`, `/backup/`, `/api`: 404. Cabeçalhos ativos (CSP, HSTS, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy). Os arquivos `src/*.js` são públicos, o que é normal num site estático com repositório público. |
| T2 segredos no git | Passou | 89 commits varridos: nenhuma chave secreta, JWT, senha de banco, chave privada ou token do GitHub; só textos de exemplo e de teste. |
| T3 chave no navegador | Passou | Só a chave `sb_publishable_...` (pública). |
| T4 banco sem login | Passou | 7 tabelas: leitura, inserção, alteração e exclusão negadas (`42501`). `rpc/excluir_minha_conta`: 401; funções internas não expostas; mapa da API exige chave secreta; GraphQL desligado; `/auth/v1/admin/users`: 401; nenhum bucket de arquivos. |
| T5 dados de outra conta | Passou (37 verificações) | B lendo, alterando e apagando registros de A nas 7 tabelas: 0 linhas. Criar ligado a paciente, empresa ou tipo de A, criar em nome de A, sobrescrever pelo mesmo id (upsert) e "puxar" o paciente para si: recusados. A conferiu tudo intacto. |
| T6 valores absurdos | Passou (19 verificações) | Negativo, gigante, texto em número, nome vazio, 10.000 caracteres, datas e horas impossíveis, status inventado, cor fora da faixa, tipo duplicado: recusados. `created_at` forjado: o banco ignora e grava a hora real. Limite de 200 tipos: o 201.º recusado (`limite_de_registros:service_types`). |
| T7 virar admin | Passou (com ressalva esperada) | O Supabase aceita `role: admin` nos metadados escritos pelo próprio usuário, mas isso não dá acesso a nada: B continuou vendo só os próprios dados. |
| T8 script nos campos | Passou | Textos com `<img onerror>`, `<svg onload>`, `</textarea><script>` em todos os campos de paciente, empresa, atendimento, recorrência e tipo e no nome da conta. Navegador automático em 17 telas (agenda, atendimento, edição, pacientes, ficha com saúde, empresas, menu, perfil, configurações, notificações, atendimentos, tipo, faturamento): nenhum elemento injetado, nenhum atributo de evento, nenhuma violação de CSP, texto mostrado literal. Link do mapa com endereço fixo do Google e texto codificado; telefone não vira link. |
| T9 força bruta | Passou | Senha errada em sequência: bloqueio `429 over_request_rate_limit` na 36.ª tentativa. Recuperação de senha não testada (gastaria os e-mails por hora). |
| T10 sair | **Achado** | Depois de "Sair", o refresh token é invalidado e `/auth/v1/user` recusa (403), **mas o access token antigo continua lendo os dados pela API até expirar (até 1 hora)**. |
| T7 (cadastro novo com metadados) | Não executado | Criaria uma 3.ª conta e gastaria e-mail; o vetor foi coberto alterando os metadados de B. |

### Achados

1. **Token continua válido por até 1 h depois de sair (T10).** Comportamento padrão do Supabase (o token é verificado só pela assinatura). Risco: quem copiou o token de um aparelho (ex.: aparelho compartilhado, extensão maliciosa) mantém acesso até ele expirar, mesmo depois de "Sair". Opções: (a) reduzir a validade do token no painel (Authentication, Sessions/JWT expiry, ex.: 15 a 30 min; o app já renova sozinho); (b) nas políticas RLS, exigir que a sessão do token ainda exista (`auth.jwt()->>'session_id'` em `auth.sessions`), que fecha na hora mas pesa em cada consulta. Recomendação: (a) agora; (b) só se houver uso em aparelho compartilhado.
2. **Existência de id revelada pela chave primária global (T5, baixo).** Ao tentar criar recorrência num paciente de A, B recebeu "chave duplicada" em vez de "não encontrado", o que confirma que aquele id existe. Exige já conhecer o uuid (impossível de adivinhar) e não revela conteúdo. Sem ação agora.
3. **Força bruta distribuída (T9, conhecido).** O limite é por IP; um atacante com muitos IPs não é barrado por conta. Hoje protegem a regra de senha forte e a ausência de CAPTCHA é risco assumido (item 19 do BACKEND.md).

## Os 14 ataques do vídeo e se valem para o projeto

| # | Ataque (vídeo) | Vale aqui? | Por quê |
|---|---|---|---|
| 1 | Digitar `/admin` | Sim, teste rápido | O site é estático na Vercel; não há rota de administração no código. Confirmar que nenhum caminho escondido existe. |
| 2 | Trocar o ID na URL (IDOR) | **Sim, prioridade** | O app fala direto com a API do Supabase (`/rest/v1/...?id=eq.<uuid>`). Quem protege é a RLS. Testado em SQL em 18/11 e 24/11, **nunca pela API real com 2 contas reais**. |
| 3 | Achar a chave da API no navegador | Sim | A chave pública (anon/publishable) está no `app.js` **de propósito**. O teste é garantir que é só ela (nunca `service_role`) e que ela sozinha não lê nada. |
| 4 | Editar o preço | Parcial | Não há venda nem pagamento; cada um só altera os próprios valores. Vale testar valores absurdos enviados direto à API. |
| 5 | Pedir −1 itens | Parcial | Equivalente: valores negativos, zero, gigantes, datas fora da faixa. O banco tem constraints; testar pela API. |
| 6 | Pagamento falso | Não | O app não cobra nada. Rever se um dia houver assinatura. |
| 7 | Resgatar cupom 100 vezes | Parcial | Não há cupom. Equivalente: repetir a mesma gravação muitas vezes (limite de registros por conta, gatilhos `*_limit`). |
| 8 | Virar admin no cadastro | **Sim** | O cadastro do Supabase aceita `user_metadata` livre, escrito pelo próprio usuário. Hoje nenhuma regra do banco lê esses metadados (conferido no SQL) e o app só usa `nome` (corta em 80). Testar e manter assim. |
| 9 | Adivinhar o código de login | Sim | Força bruta de senha e de recuperação. Limites do Supabase Auth (30 por 5 min por IP), senha forte, e o teto de 2 e-mails por hora (item 18 do BACKEND.md). |
| 10 | Prompt injection na IA | Não | O app não tem IA. |
| 11 | Script no nome de usuário (XSS) | **Sim** | Nome do cadastro, nomes de paciente, empresa e tipo e campos de texto vão para `innerHTML` em várias telas. A auditoria de 16/11 testou com banco simulado; agora os dados vêm do Supabase e de outro aparelho. |
| 12 | Enviar algo que não é foto | Não | O app não tem envio de arquivo (o restaurar backup JSON foi removido em 25/11). Rever se um dia houver foto ou anexo. |
| 13 | Achar o `.env` | **Sim** | O repositório do app é público. Conferir histórico do git e caminhos do site (`/.env`, `/.git/`). |
| 14 | Consultar o banco direto | **Sim, prioridade** | Com a chave pública qualquer um chama a API do Supabase: tabelas, funções (`rpc`) e GraphQL. |

Resumo: **10 valem** (6 integralmente, 4 em versão adaptada), **4 não se aplicam** hoje (6, 10, 12 e parte do 7).

## Preparação

- Usar o projeto `cuidar-em-casa-teste` e o site https://cuidar-em-casa-three.vercel.app.
- Duas contas de teste, **A** e **B**, sem dados reais de pacientes. Atenção ao limite de 2 e-mails por hora para confirmar cadastro.
- Pegar o token de cada conta: entrar no app, abrir as ferramentas do navegador e copiar o `access_token` da sessão salva.
- Variáveis usadas abaixo: `URL=https://ynbqblvdtgwabczbssfp.supabase.co`, `ANON=<chave pública do app.js>`, `TA` e `TB` = tokens de A e B, `PID_A` = id de um paciente de A.
- Ao terminar: apagar as duas contas pelo próprio app (Excluir minha conta).

## Roteiro de testes

### T1. Caminhos escondidos no site (ataques 1 e 13)
Abrir ou chamar com `curl -I`: `/admin`, `/admin.html`, `/.env`, `/.env.local`, `/.git/config`, `/vercel.json`, `/src/`, `/backup/`.
**Esperado:** nenhum devolve conteúdo sensível. `vercel.json` público não é grave (só tem cabeçalhos), mas registrar.

### T2. Segredos no repositório (ataque 13)
Rodar `gitleaks detect` (ou `git log -p --all` buscando `service_role`, `eyJ`, `password`, `SUPABASE_`) em **todo o histórico**.
**Esperado:** nenhum segredo. Busca rápida feita em 30/11: nada de `service_role` nem `.env` no histórico; falta a varredura completa.

### T3. Que chave está no navegador (ataque 3)
Abrir `app.js` publicado, copiar a chave e decodificar o JWT (parte do meio, base64).
**Esperado:** `"role":"anon"` ou chave `sb_publishable_...`. Se aparecer `service_role` ou `sb_secret_...`, é incidente: trocar a chave no painel imediatamente.

### T4. Banco sem login (ataque 14)
Só com `ANON`, sem token de usuário:
```
curl "$URL/rest/v1/patients?select=*" -H "apikey: $ANON"
curl "$URL/rest/v1/visits?select=*" -H "apikey: $ANON"
curl -X POST "$URL/rest/v1/rpc/excluir_minha_conta" -H "apikey: $ANON"
curl -X POST "$URL/graphql/v1" -H "apikey: $ANON" -H "Content-Type: application/json" -d '{"query":"{ __schema { types { name } } }"}'
```
**Esperado:** erro de permissão (`42501`/401) ou lista vazia em todos; GraphQL sem nomes de tabelas do app. Repetir para as 7 tabelas.

### T5. Ler e mexer nos dados de outra conta (ataques 2 e 14)
Com o token de **B** e o id de um paciente de **A**:
```
curl "$URL/rest/v1/patients?id=eq.$PID_A" -H "apikey: $ANON" -H "Authorization: Bearer $TB"
curl -X PATCH "$URL/rest/v1/patients?id=eq.$PID_A" -H "apikey: $ANON" -H "Authorization: Bearer $TB" -H "Content-Type: application/json" -d '{"nome":"invadido"}'
curl -X DELETE "$URL/rest/v1/patients?id=eq.$PID_A" -H "apikey: $ANON" -H "Authorization: Bearer $TB"
curl -X POST "$URL/rest/v1/visits" -H "apikey: $ANON" -H "Authorization: Bearer $TB" -H "Content-Type: application/json" -d '{"patient_id":"'$PID_A'","data":"2026-12-01","hora":"08:00","status":"agendado"}'
curl -X POST "$URL/rest/v1/patients" -H "apikey: $ANON" -H "Authorization: Bearer $TB" -H "Content-Type: application/json" -d '{"nome":"x","user_id":"<id de A>"}'
```
**Esperado:** leitura vazia, PATCH/DELETE afetam 0 linhas, inserções recusadas. Conferir depois, como A, que nada mudou. Repetir com `companies`, `visits`, `recurrences`, `recurrence_exceptions`, `service_types`, `profiles`.

### T6. Valores absurdos direto na API (ataques 4, 5 e 7)
Com o token de A, gravar pela API (fora da tela): `valor` = −1, 0, 1e12, `"abc"`; `status` = `"pago"`; `data` = `1800-01-01`; `hora` = `25:00`; textos com 10.000 caracteres; `dias` = `{7}`; `cor` = 5000; `valor_snapshot` negativo.
**Esperado:** todos recusados pelo banco. Depois, inserir em laço até passar do limite de registros (ex.: 201 tipos) e ver o erro `limite_de_registros`.

### T7. Virar admin no cadastro (ataque 8)
Cadastrar pela API com metadados extras:
```
curl -X POST "$URL/auth/v1/signup" -H "apikey: $ANON" -H "Content-Type: application/json" \
  -d '{"email":"<teste>","password":"<senha forte>","data":{"nome":"Teste","role":"admin","is_admin":true}}'
```
**Esperado:** a conta nova é comum: vê só os próprios dados (repetir T5 com ela). Regra para o futuro: **nunca** usar `user_metadata` em políticas RLS nem para dar privilégio; se um dia houver papel de administrador, usar `app_metadata` (só o servidor escreve) ou uma tabela própria.

### T8. Script no nome e nos campos (ataque 11)
Gravar, pelo app e pela API, nomes como:
`<img src=x onerror=alert(1)>`, `"><svg onload=alert(1)>`, `</script><script>alert(1)</script>`, `javascript:alert(1)`.
Locais: nome do cadastro (`data.nome` no signup), perfil, paciente (todos os campos), empresa, tipo de atendimento, observações. Abrir **todas** as telas (agenda, lista, ficha, relatório, menu, Atendimentos) em outro aparelho.
**Esperado:** o texto aparece literal, nada executa, e o console não mostra violação de CSP (se mostrar, a CSP bloqueou algo que escapou do escape: corrigir o escape mesmo assim). Exportar o CSV e abrir no Excel com nome começando por `=`: deve vir neutralizado.

### T9. Força bruta no login e na recuperação (ataque 9)
Com uma conta de teste: errar a senha ~35 vezes seguidas em poucos minutos (ou um laço curto de `curl` em `/auth/v1/token?grant_type=password`). Pedir recuperação de senha 3 vezes na mesma hora.
**Esperado:** bloqueio por limite (429) antes de 35 tentativas; a tela mostra mensagem clara. Recuperação: o 3.º pedido não envia e-mail (limite de 2/h do envio embutido), confirmando o risco já registrado: **SMTP próprio é obrigatório antes de abrir a terceiros**. Conferir no painel: tamanho mínimo e exigências da senha.
Não rodar este teste com volume alto: é só para ver o limite agir.

### T10. Cabeçalhos e sessão (complementar)
Verificar o site em securityheaders.com e Mozilla Observatory (a CSP do `vercel.json` já é estrita, com `unsafe-inline` só em estilo). Conferir que "Sair" apaga o token do armazenamento do navegador e que um token antigo, depois de sair, é recusado pela API (`/auth/v1/user` → 401 após o logout, ou expira em até 1 hora).

## Ordem sugerida

1. T3, T4, T5 (vazamento de dados de saúde entre contas: o pior cenário).
2. T8 e T7 (execução de código e privilégio).
3. T1, T2, T6, T9, T10.

## Fora do escopo do vídeo, mas lembrar

- Senhas vazadas desligada (depende do plano Pro, item 20 do BACKEND.md).
- Cadastro sem CAPTCHA (decisão de 30/11, item 19): T9 mostra o efeito prático.
- Os testes T4, T5 e T7 podem virar teste automatizado contra o projeto de teste (script `curl` com 2 contas), rodado antes de cada publicação.

## Complemento de 02/12/2026: o que sobra no aparelho, notas de cabeçalhos e advisors

### Item B da auditoria de 16/11: o que fica no aparelho depois de "Sair"
Teste de navegador contra o Supabase simulado (`harness.py`): entrar, cadastrar um paciente com nome marcado, sair, e listar `localStorage`, `sessionStorage`, cookies, Cache Storage, IndexedDB e service workers. Repetido com e sem "Manter conectado".
- **Antes de sair:** só existe a chave da sessão (`cuidar-em-casa:sb`) e, quando o usuário mexe nelas, as preferências de ocultar valores e saúde. **O nome do paciente nunca aparece no armazenamento do aparelho.**
- **Depois de sair:** tudo vazio (0 chaves, 0 cookies, 0 caches, 0 bancos, 0 service workers). Nenhum token sobra. O nome do paciente também não está na tela.
- **Conclusão:** o item B está fechado. Os dados dos pacientes só ficam em memória e no servidor. O código confere: `sair()` limpa a sessão e troca os dados pelos de demonstração (`account.js`). A cópia em texto puro no `localStorage` da v14 não existe mais. Teste em `scratchpad`, não incluído no repositório; para repetir, usar o mesmo roteiro do `t2.py` e conferir o armazenamento depois do logout.

### Cabeçalhos de segurança
- **Mozilla Observatory (MDN): nota A+, 125 pontos, 12 de 12 testes.** Consultado em 02/12/2026 pela API pública (`observatory-api.mdn.mozilla.net`).
- **securityheaders.com:** passou a exigir chave de API, então a nota não foi obtida. Os mesmos cabeçalhos foram conferidos por `curl` em 30/11 (CSP, HSTS, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy). Único ponto fraco conhecido: `style-src` ainda aceita `'unsafe-inline'` (item C da auditoria).

### Advisors do Supabase (02/12/2026, projeto `cuidar-em-casa-teste`)
- **Segurança, 2 avisos, ambos conhecidos:**
  1. `excluir_minha_conta()` pode ser executada por usuários logados via `/rest/v1/rpc/`. **É de propósito**: é o botão "Excluir minha conta". A função não recebe parâmetro (o alvo é sempre `auth.uid()`), tem `search_path` vazio, só executa para `authenticated` (conferido em T4: sem login, 401) e exige senha confirmada há menos de 10 minutos.
  2. Proteção contra senhas vazadas desligada: depende do plano Pro (decisão de 30/11).
- **Performance, só informativos:** 4 índices ainda sem uso (`visits_service_type_idx`, `recurrences_service_type_idx`, `patients_user_company_idx`, `visits_user_data_idx`). Esperado com poucos dados; reavaliar quando houver uso real, não remover agora.
