# Quadro de tarefas pendentes (04/12/2026)

Levantado a partir do estado real da `main`, do `BACKEND.md` §11, do `ESTRUTURA_BASE.md`, do `LEIA-ME_HANDOFF.md`, dos relatórios de segurança e do repositório privado do backup. Cada tarefa tem uma **frente** (uma sessão). O usuário só é consultado nos **casos essenciais** (abaixo).

## 1. Como cada sessão trabalha

1. Ler antes: `planejamento/ESTRUTURA_BASE.md` §7 (regras do projeto) e este arquivo.
2. Trabalhar numa **worktree própria**, criada a partir de `origin/main`, nunca na pasta principal do usuário (ela é compartilhada e pode estar em outra branch).
3. Rodar a bateria com a **base de portas da sua frente**, para duas sessões não se atrapalharem:
   `CUIDAR_PORTA_BASE=<base> bash fonte-e-ferramentas/testes/rodar_testes.sh` (site = base, Supabase simulado = base+1, ViaCEP simulado = base+2).
   Bases: coordenação **8765** (padrão) · Dados e backup **9100** · Segurança **9200** · Interface **9300** · Qualidade e documentação **9400**.
4. Regras de sempre: teste escrito antes e falhando pelo motivo certo; mutações de controle; mudança de comportamento em PR próprio; migração só depois de ensaiada em PostgreSQL local (Docker) e **sempre antes** do app que a usa; nunca dado de paciente, chave ou segredo no repositório (ele é **público**).
5. **Instabilidade conhecida dos testes de navegador** (tarefa Q2): se um teste falhar no primeiro carregamento de página, rode **uma vez** o mesmo teste isolado e depois a bateria de novo. Passou nas duas e não repetiu: registre no PR como instabilidade. Repetiu: é defeito, investigue. Nunca esconda com repetição automática.
6. **Docker Desktop:** pode ligar se precisar. **Não feche**: outra sessão pode estar usando. Quem fecha é a coordenação, no fim.
7. **Entrega:** abrir PR, descrever o que foi feito e verificado e avisar a coordenação. **Quem faz o merge é a coordenação** (um de cada vez, rodando a bateria no resultado da junção). Marcar o status da sua tarefa neste arquivo, no mesmo PR.
8. Mudança **visual**: regra permanente do usuário. Gerar prints **antes e depois** (390 px e 340 px) e **não commitar** antes de ele ver. A sessão deixa o resultado numa pasta e avisa a coordenação.

## 2. Quando perguntar ao usuário (casos essenciais)

Pergunte **só** nestes casos; em todo o resto, decida, documente a decisão no PR e siga:

- **Destruir ou alterar dado real** em produção: `DROP`, `DELETE`, `TRUNCATE`, `UPDATE` de dados de contas reais, apagar contas. (Migração **aditiva**, ensaiada e compatível com o app antigo, pode ser aplicada sem perguntar.)
- **Segredos, chaves, senhas, tokens** e qualquer coisa nos painéis do usuário (Supabase, Vercel, GitHub, e-mail, domínio) ou no repositório privado do backup.
- **Gasto, plano pago, conta nova** ou serviço externo que passe a receber dado.
- **Privacidade e acesso a dados de saúde** (LGPD), regras de autenticação e de quem vê o quê.
- **Mudança visual**: prints antes e depois, sem commit (regra do item 8 acima).
- **Mudança no cálculo de dinheiro** (faturamento, `valor_snapshot`).
- Qualquer coisa que a sessão **não consiga verificar** com evidência.

## 3. Tarefas por frente

Prioridade: **P1** fazer já · **P2** em seguida · **P3** quando houver espaço. Status: `aberta` · `em andamento` · `PR #n` · `feita` · `bloqueada: motivo`.

### Frente D — Dados e backup (base 9100)

| ID | P | Tarefa | Pronto quando | Status |
|---|---|---|---|---|
| D1 | P1 | **Registrar a verificação do backup automático.** Em 04/12/2026 o repositório privado tinha 8 execuções seguidas com sucesso (26/11 a 04/12). Conferir também o fluxo `lembrete-ensaio.yml`, e se o `restaurar.sh` do repositório privado é idêntico ao da `main` (ignorar fim de linha). | Resultado registrado em `BACKEND.md` §13 e em `backup/README.md`; divergência, se houver, corrigida (o envio ao repositório privado é feito pela coordenação). | aberta |
| D2 | P2 | **Rodar os avisos (advisors) de segurança e de desempenho do Supabase.** Tratar os de desempenho com migração aditiva (ex.: índices em chaves estrangeiras), ensaiada no Docker. Registrar o que é esperado: senhas vazadas (§11 item 20) e `excluir_minha_conta` (item 23). | Lista no `BACKEND.md` com cada aviso: corrigido, esperado ou adiado, com motivo. | aberta |
| D3 | P2 | **Teste que impede esquecer migração no ensaio do backup.** Hoje cada migração nova é incluída à mão em `ensaio-local.sh` e nos outros ensaios. Um teste unitário compara `backend/sql/*.sql` com as listas dos ensaios e falha se faltar alguma. | Teste novo falhando antes (arquivo propositalmente fora da lista) e passando depois. | aberta |
| D4 | P3 | **§11 item 16: tipos de exemplo vão para `service_types`.** Decisão padrão: quando há dados de exemplo e a pessoa grava algo, não gravar nomes de tipo que só existem por causa do exemplo (os tipos padrão ficam). Teste antes. | PR com teste e mutações. | aberta |
| D5 | P3 | **Fechar no `BACKEND.md` §11 as decisões que já têm resposta de fato:** item 2 (recorrências ficam no cliente, funciona e está testado), item 9 (exclusão de conta é imediata, implementada), item 14 (tabelas `settings` e de auditoria: adiadas para a fase H, LGPD), item 17 (lista de tipos vazia mostra os padrões: mantido). | Cada item marcado com data e motivo. Só documentação. | aberta |

### Frente S — Segurança (base 9200)

| ID | P | Tarefa | Pronto quando | Status |
|---|---|---|---|---|
| S1 | P1 | **Teste automático de segurança** (`fonte-e-ferramentas/testes/seguranca.sh`) com os testes T4, T5 e T7 de `seguranca/TESTES_ATAQUES_BASICOS_2026-11-30.md` (banco sem login, isolamento entre duas contas, intruso) mais a conferência dos cabeçalhos da produção (CSP, `no-store`, marcador). Usa **duas contas descartáveis** criadas por ele e **apagadas no fim** com `excluir_minha_conta`; nunca toca em conta real. Se o cadastro exigir confirmação por e-mail, e a conta descartável não puder ser criada, parar e relatar. | Roda de ponta a ponta, deixa 0 contas de teste, relatório no documento de testes. | PR (este); modo sem chave feito, modo com contas ensaiado no Supabase local; falta a rodada com chave na produção (V9) |
| S2 | P2 | **Teste que impede endereço externo novo sem registro.** Um teste unitário varre `site/src` e `site/*.js` atrás de endereços `http(s)://` e falha se aparecer um que não esteja na política de segurança (hoje: Supabase e ViaCEP) e na documentação. | Teste falhando antes (endereço fictício no código) e passando depois. | aberta |
| S3 | P2 | **Política de senha no servidor.** Verificar com uma conta descartável se o Supabase recusa senha fraca ou só o app a recusa; registrar no `BACKEND.md` §11 item 13. | Resultado registrado, conta de teste apagada. | PR (este): feita sem criar conta (servidor exige 8 + 4 classes) |
| S4 | P2 | **Auditoria dos cabeçalhos da produção** contra uma lista de verificação (HSTS, COOP, Permissions-Policy, Referrer-Policy, CORP, política de cache). | Tabela no documento de auditoria com o que falta e a proposta; ajustes no `vercel.json` (lembrar: mudou o cabeçalho, troca o marcador do `index.html`; o teste acusa). | aberta |
| S5 | P3 | **Preparar a mitigação do §11 item 22** (token vale até 1 h depois de "Sair"): texto passo a passo para o usuário reduzir a validade no painel e um teste que mede a validade real do token (`exp − iat`) depois da mudança. | Roteiro e teste prontos (a mudança no painel é do usuário, ver V2). | PR (este): roteiro e medição prontos; falta V2 e V9 |

### Frente U — Interface (base 9300) — regra do item 8: prints antes e depois, **sem commit** até o usuário ver

| ID | P | Tarefa | Pronto quando | Status |
|---|---|---|---|---|
| U1 | P1 | **Varredura de todas as telas em 320, 360, 390, 768 e 1280 px**: agenda, pacientes, empresas, menu, perfil, configurações, atendimentos, faturamento, fichas (paciente, empresa, atendimento), formulários, calendário e hora, avisos. Procurar rolagem lateral, texto cortado, botões sobrepostos, alvos de toque menores que 44 px. (Em 02/12 a revisão achou telefone cortado em 320 px; não há registro de uma varredura completa.) | Relatório com prints antes e depois e as correções num diff **não commitado**, mais um teste de navegador que mede cada tela. | aberta |
| U2 | P2 | **Acessibilidade:** contraste (nível AA), foco visível, ordem de tabulação nas folhas, avisos lidos por leitor de tela (`role`, `aria-live`), rótulos de todas as caixas. | Relatório e correções com prints; teste que confere rótulos e papéis. | aberta |
| U3 | P3 | **Estados vazios e mensagens de erro:** revisar o texto de cada mensagem (clareza, tom, o que fazer em seguida). | Lista de mudanças com antes e depois; nada commitado sem o usuário ver. | aberta |

### Frente Q — Qualidade, documentação e infraestrutura (base 9400)

| ID | P | Tarefa | Pronto quando | Status |
|---|---|---|---|---|
| Q1 | P1 | **Verificação automática no GitHub (CI).** Hoje não existe nenhuma: os testes só rodam na máquina de quem lembra. Fluxo em `.github/workflows/` que, em cada PR e em cada envio à `main`, instala Node, Python e Playwright e roda `rodar_testes.sh` (lint, unitários e navegador). Repositório público, **sem segredos**. | Fluxo verde num PR de verificação, com o tempo de execução registrado. Não ligar proteção de branch (é configuração do repositório: caso essencial, ver V8). | aberta |
| Q2 | P1 | **Diagnosticar a instabilidade intermitente dos testes de navegador.** 2 falhas em cerca de 8 rodadas completas (04/12/2026), nas duas vezes no **primeiro carregamento** de uma página de teste (`t1` e `t13`), passando em seguida sem mudar nada; uma delas rodando duas baterias juntas. Achar a causa (corrida na subida dos servidores, tempo limite sob carga, algo no próprio app?) e corrigir. | 10 rodadas seguidas sem falha, 3 delas com duas baterias em paralelo; causa registrada. | aberta |
| Q3 | P1 | **Sincronizar a documentação com a realidade.** `LEIA-ME_HANDOFF.md` (contagem de testes e hashes de integridade desatualizados, pendências), `ESTRUTURA_BASE.md` (roadmap v19/v20), `BACKEND.md` §11, `versoes/INDICE.md`, o `README` dos testes (`CUIDAR_PORTA_BASE`) e a regra do marcador. Salvar o snapshot `versoes/v21_...` do estado atual (o último é de 25/11). | Documentos coerentes com a `main`; snapshot salvo e listado. | aberta |
| Q4 | P3 | **Troca de deploy:** por alguns segundos o app novo pode pedir um módulo antigo (visto em 24/11). Só avaliar versionar os caminhos se o Q2 mostrar relação; **não fazer sem necessidade**. | Avaliação registrada. | aberta |

## 4. Tarefas que só o usuário pode fazer (não dependem de sessão)

| ID | Quando | O que | Como |
|---|---|---|---|
| V1 | até **25/02/2027** | **Ensaio de restauração real do backup**, com a sua chave. O `restaurar.sh` mudou duas vezes em 25/11. | `git pull` em `C:\Users\Adamo Cutrim\cuidar-em-casa-backups` e seguir `backup/ROTEIRO_RESTAURACAO.md` num projeto Supabase descartável. |
| V2 | quando puder | **Reduzir a validade do token de acesso** para 15 a 30 minutos (§11 item 22: depois de "Sair" o token antigo ainda vale até 1 h). | Painel do Supabase, Project Settings, JWT Keys, "Access token expiry time" (roteiro passo a passo em `seguranca/TESTES_ATAQUES_BASICOS_2026-11-30.md`, fim do arquivo). Depois, medir com a V9 usando `CUIDAR_VALIDADE_MAX_MIN=30`. |
| V9 | quando puder (e antes de cada publicação importante) | **Rodar o teste de segurança com contas descartáveis** (T5 isolamento entre contas, T7 metadados de admin, S5 validade do token). Só o dono do projeto tem a chave secreta; ninguém da equipe a usa. | No Git Bash, na pasta do repositório: `read -rs CUIDAR_CHAVE_SECRETA && export CUIDAR_CHAVE_SECRETA && bash cuidar-em-casa-contexto/fonte-e-ferramentas/testes/seguranca.sh; unset CUIDAR_CHAVE_SECRETA`. O `read -rs` espera a chave sem mostrar nada: cole a chave secreta (Supabase, Project Settings, API Keys, chave `sb_secret_...` ou a `service_role`) e tecle Enter. Esperado: no topo "modo com contas descartaveis"; "contagem inicial: usuarios N, ..."; "a contagem enxerga as 2 contas novas (usuarios N -> N+2)"; seções T4, S3, Dados da conta A, T5, T7, A confere, S5 ("o token vale 3600 s (60 min)" até a V2); "conta a/b apagada com excluir_minha_conta"; "contagem final igual a inicial"; por fim `Resultado: NNN OK, 0 falhas`. Qualquer `FALHA` (principalmente em T5 ou T7, ou contagem final diferente): mandar a saída para a frente S. A saída não mostra chave, senha nem token. |
| V3 | quando houver | **Relatório da Strix** (teste de invasão, a tag de verificação já está no site). | Entregar o relatório; a frente S tria e corrige. |
| V4 | antes do lançamento | **LGPD:** política de privacidade e revisão com profissional (§11 itens 4, 5, 9 e 21). | Levar a lista do §11 item 21. |
| V5 | no lançamento | **SMTP próprio e domínio** (§11 item 18; hoje o envio embutido permite só 2 e-mails por hora). | Brevo ou Resend, plano no §11 item 18. |
| V6 | quando puder | **Conferir o painel de Autenticação** (§11 item 13): exigir confirmação de e-mail? tamanho mínimo da senha? | Anotar as respostas; a frente S confere o efeito (S3). |
| V7 | no lançamento | **Reavaliar o plano Pro** (traz senhas vazadas e o backup nativo). Decisão atual: continuar no gratuito. | Decisão do usuário. |
| V8 | depois do Q1 | **Proteção da branch `main` exigindo o CI verde** (configuração do repositório). | Settings do GitHub, depois que o Q1 estiver estável. |

## 5. Cancelado ou adiado por decisão

- **Uso sem internet** (v20a, v20b e v20c): feito e desfeito em 25/11/2026 por segurança e estabilidade. Não propor de novo sem pedido do usuário.
- **CAPTCHA no cadastro:** não será usado (decisão de 30/11/2026, risco assumido).
- **Limpeza do código do uso sem internet** (`site/sw.js` e `limparUsoSemInternet` em `app.js`): remover **a partir de 01/03/2027**.
