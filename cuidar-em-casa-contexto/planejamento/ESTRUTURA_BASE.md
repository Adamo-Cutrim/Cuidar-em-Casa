# Cuidar em Casa: base de estrutura e planejamento

Última atualização: 18/11/2026 · Versão analisada: v14 (16/11/2026 22:59) · Status: **documento-base da frente de estrutura e planejamento**

> Leia este arquivo antes de qualquer mudança de estrutura, organização de código, nova funcionalidade ou refatoração. Ele não substitui os outros documentos: aponta para eles e diz em que ordem mexer.
>
> Convenções: **[Fato]** vem do código v14 ou dos documentos do projeto. **[Proposta]** é sugestão deste documento, ainda sem aprovação do usuário. **[Decisão]** foi aprovada pelo usuário (com data).

---

## 1. Mapa dos documentos do projeto

| Arquivo | Papel | Quando ler |
|---|---|---|
| `planejamento/ESTRUTURA_BASE.md` (este) | Estrutura do código, roteiro, regras de trabalho | Antes de qualquer mudança |
| `backend/BACKEND.md` | Referência de back-end: modelo de dados, regras de negócio, esquema Supabase, migração | Antes de mexer em dados, login, banco ou hospedagem |
| `backend/sql/2026-11-18_migracoes_aplicadas.sql` | Registro do SQL aplicado no Supabase de testes | Ao criar nova migração (não rodar de novo) |
| `deploy/PLANO_SUPABASE.md` | Plano em fases A a I | Para saber a fase atual e a próxima |
| `seguranca/AUDITORIA_2026-11-16.md` | Auditoria da v14 (itens A a K) | Antes de publicar ou mexer em segurança |
| `versoes/INDICE.md` + `versoes/vNN_*.html` | Histórico e cópias completas do app | Para partir da última versão e registrar a nova |

**Fonte da verdade do código:** `site/` no repositório (desde a v16); cópias de cada versão em `versoes/`. Desde a v17 o código está dividido em módulos: `site/app.js` (só a entrada) e `site/src/`: **core/** (datas, texto, dinheiro, ids, limites), **domain/** (validação, consultas, recorrência, faturamento), **data/** (cliente do Supabase e sessão, mapa estado ↔ linhas, envio), **app/** (estado compartilhado `st`, estado da tela, carregar/gravar, catálogo e exemplos) e **ui/** (campos de data/hora, janelas, telas, fichas, formulários, ações, conta, relatório, backup).

---

## 2. Estado atual em uma tela

- **[Fato]** Um único arquivo HTML (~1.900 linhas) com CSS e JS inline, sem bibliotecas, rodando **dentro do Claude** (`window.claude.use('db' | 'user' | 'downloads')`).
- **[Fato]** Dados num documento único por usuário (limite 256 KiB) + cópia em texto puro no `localStorage`.
- **[Fato]** Login é trava local (PBKDF2 no navegador), não é segurança real.
- **[Fato]** Supabase de testes com esquema normalizado, RLS e testes de isolamento, **vazio e ainda não ligado ao app**.
- **[Fato]** Sem repositório, sem testes automatizados, sem host escolhido.
- **[Atualização 18/11/2026]** Os itens acima descrevem a v14. Desde então: repositório `Adamo-Cutrim/cuidar-em-casa` no GitHub; v15 (site independente) ligada ao Supabase Auth e ao esquema normalizado; testes de navegador em `fonte-e-ferramentas/testes/`; publicado na **Vercel** em https://cuidar-em-casa-three.vercel.app com deploy automático a cada merge na `main`.
- **Fase do plano:** B concluída no banco de testes; **A (v15 + organização do código) ainda pendente**, e ela é pré-requisito para C e D.

---

## 3. Anatomia do código v14

O arquivo já está dividido em blocos comentados. Este é o mapa para quem for mexer ou separar em módulos.

### 3.1 Blocos do JavaScript (na ordem do arquivo) — descreve a v14; desde a v17 cada bloco virou módulo em `site/src/` (seção 2)

| Bloco no código | Responsabilidade | Funções principais | Depende de |
|---|---|---|---|
| utilidades | Formatação, datas, ids, escape | `esc`, `uid`, `iso`, `fromIso`, `addDays`, `startOfWeek`, `parseMoney`, `age`, `norm`, `ic` | nada |
| campo de data / hora | Campos digitáveis + calendário + roda de rolagem | `dateField`, `maskDate`, `brToIso`, `timeField`, `maskTime`, `parseTime`, `cal*`, `wheel*`, `time*` | utilidades |
| estado e armazenamento | Estado `S`, validação, exemplos, gravação | `normalize` (+ `normPatient/Company/Visit/Rec`), `makeDemo`, `initState`, `commit`, `flush`, `initDb`, `statusText` | utilidades, `window.claude` |
| relatório de faturamento | Totais, agrupamentos, CSV, resumo | `repData`, `repRender`, `repCsv`, `repText`, `repInit` | consultas, recorrência |
| conta e acesso | Cadastro, entrada, bloqueio, senha, menu, perfil | `hashPw`, `makeConta`, `doEntrar`, `doCriar`, `doReset`, `doSenha`, `lock*`, `renderGate`, `openMenu`, `openProfile` | estado, janelas |
| consultas | Busca e formatação de entidades, tipos de atendimento | `findPatient`, `findCompany`, `pValue`, `money`, `chip`, `avatar`, `tiposList`, `addTipo`, `renameTipo`, `deleteTipo` | estado |
| recorrência (dentro de consultas) | Ocorrências virtuais e materialização | `recOccurs`, `virtualOf`, `visitsBetween`, `visitById`, `resolveVisit`, `closeRecurrence`, `recSig`, `recText` | estado |
| telas | Cabeçalho, abas, botão flutuante, listas | `renderAll`, `renderTop`, `renderTabs`, `renderFab`, `renderView`, `viewAgenda`, `viewPacientes`, `renderPatientList`, `viewTipos`, `viewEmpresas` | consultas, recorrência |
| janelas | Folha de baixo, confirmação, toast, cópia | `openSheet`, `closeSheet`, `setInert`, `toast`, `copyText`, `askBlock`, `askMove`, `kv`, `kvCopy` | utilidades |
| detalhes | Fichas de atendimento, paciente, empresa | `openVisit`, `openPatient`, `openCompany` | consultas, janelas |
| formulários | Cadastro e edição + gravação | `patientForm`, `companyForm`, `visitForm`, `tipoForm`, `linkForm`, `save*`, `readForm`, `fail` | tudo acima |
| ações | Tabela `A` de `data-action` + ouvintes globais (click, submit, input, change, keydown) | `A[...]` | tudo acima |
| início | Inicialização | `initState`, `decideGate`, `initDb` | tudo |

**Padrões que valem manter:** delegação de eventos por `data-action` (sem `onclick` inline); todo texto passa por `esc()` antes de entrar no HTML; tudo que vem de fora passa por `normalize()`; ids só `[A-Za-z0-9_-]`.

**Pontos frágeis para quem refatorar:**
- Estado global mutável (`S`, `ui`, `auth`, `hide`) acessado de todos os blocos.
- Telas re-renderizadas por `innerHTML` inteiro: perde foco e rolagem (o relatório já compensa à mão).
- A regra de recorrência (BACKEND §5.1) é a parte mais arriscada de mudar. **Desde a v17 parte 2 vive em `site/src/domain/recurrence.js`** (era 8 funções espalhadas no `app.js`), com 17 testes unitários de regra.
- Id da ocorrência virtual (`r-{pacienteId}-{data}`) é decodificado por posição (`slice(2,-11)`): funciona com uuid, mas qualquer mudança de formato quebra.
- Gravação e camada de dados (`commit`/`flush`/`initDb`) estão acopladas ao `window.claude`. Trocar por Supabase hoje exige mexer no meio do arquivo.

### 3.2 CSS

- Tokens em `:root` (cores, 6 paletas de empresa `c0`..`c5`, fontes, coluna de 520px). Visual claro, mobile, com safe-area.
- Blocos: cabeçalho, botões, semana, rota do dia, etiquetas, listas, navegação, formulários, janela, entrada e conta, relatório, detalhes, campos de data/hora.

### 3.3 Problemas encontrados nesta análise (**E1 a E5 corrigidos em 23/11/2026, v16 parte 1**)

| # | Problema | Efeito | Onde |
|---|---|---|---|
| E1 ✅ | A classe `.route` é definida duas vezes: na rota do dia (`ol.route`, `margin:0`) e na arte da tela de entrada (`background: accent-soft`, `padding`, `margin-bottom:24px`). A segunda vence. | A lista de atendimentos da agenda herda fundo verde-claro, borda arredondada e espaçamento da arte do login. **Verificado na tela e corrigido:** a arte do login agora usa `.gate-art`. | CSS "Rota do dia" × "Entrada e conta" |
| E2 ✅ | `maxlength` dos campos diferente do limite do validador/banco: tipo de atendimento 40 (limite 60), telefone do perfil 30 (limite 60), nome 80. | Sem perda de dado, mas regra duplicada e inconsistente. Corrigido: constante `LIM` em `app.js` usada pelo validador e pelos campos (tipo 60, telefone 60, registro 60, profissão 100, cidade 100, nome 80). | `tipoField`, `tipoForm`, `openProfile` |
| E3 ✅ | Estilos inline (`style="..."`) em perfil, menu, rótulos de busca e dicas. | Impede CSP sem `unsafe-inline` (auditoria C). Corrigido: classes no CSS, zero `style="` no app. O `vercel.json` ainda tem `'unsafe-inline'` em `style-src`; removê-lo é um passo à parte. | `openMenu`, `openProfile`, `viewPacientes`, `linkForm`, `viewTipos` |
| E4 ✅ | Classe utilitária `sr` usada mas não definida no CSS (o efeito vem do `style` inline). | Mesma causa de E3. | `viewPacientes` |
| E5 ✅ | Parâmetro sem uso `keepOffset` em `setWeek`. | Só limpeza. Removido. | ações |
| E6 ✅ | `parseMoney` tratava o ponto como decimal quando não havia vírgula (`"1.234"` virava 1,23) e descartava o sinal de menos (`"-5"` gravava 5). | **Corrigido em 24/11/2026:** ponto que forma milhar (`1.234`, `12.345.678`) é milhar; ponto com 1 ou 2 casas continua decimal; negativo ou ≥ 1 bilhão pede valor válido (mesmo limite de `numOrNull`). | `core/money.js` |
| E7 ✅ | `keepExtra` copiava campos opcionais conhecidos mesmo quando o validador os recusava: `serieData: "2026-02-30"` ia ao banco (o Postgres recusava o lote de atendimentos; recorrências, tipos e exclusões não eram salvos e itens excluídos voltavam ao recarregar), `ex: "sim"` virava exemplo, `virtual: true` nunca era gravado. | **Corrigido em 24/11/2026:** `keepExtra` recebe a lista de campos já tratados de cada entidade e não os copia crus. Teste de navegador do cenário em `t3.py` (seção H). | `domain/validation.js` |

---

## 4. Estrutura alvo do projeto **[Proposta]**

Objetivo: separar **regras de negócio** (testáveis, sem tela) de **tela** e de **onde os dados moram**, para que trocar `window.claude` por Supabase seja trocar um arquivo, não reescrever o app.

```
cuidar-em-casa/
├─ index.html                  # só a casca: <header>, <main>, <nav>, raízes de janela
├─ styles/
│  ├─ tokens.css               # :root (cores, fontes, paletas de empresa)
│  ├─ base.css                 # reset, tipografia, foco, formulários
│  └─ components.css           # botões, listas, janela, agenda, relatório, campos
├─ fonts/                      # Bricolage Grotesque + Figtree locais (auditoria D)
├─ src/
│  ├─ main.js                  # inicialização
│  ├─ core/                    # sem DOM, sem dados
│  │  ├─ dates.js              # iso, fromIso, addDays, brToIso, parseTime, age
│  │  ├─ money.js              # parseMoney, BRL
│  │  ├─ text.js               # esc, norm, cleanName, initials
│  │  └─ limits.js             # SHORT, LONG e limites por campo (fonte única: resolve E2)
│  ├─ domain/                  # regras de negócio puras (alvo dos testes)
│  │  ├─ validation.js         # normalize e normPatient/Company/Visit/Rec
│  │  ├─ recurrence.js         # recOccurs, expandir período, materializar, closeRecurrence
│  │  ├─ billing.js            # repData, CSV, resumo
│  │  └─ service-types.js      # lista, criar, renomear, excluir tipos
│  ├─ data/                    # ONDE os dados moram (interface única)
│  │  ├─ repository.js         # contrato: listar/gravar/excluir por entidade e por mês
│  │  ├─ repo-claude.js        # implementação atual (documento único) — temporária
│  │  ├─ repo-supabase.js      # implementação nova (fase D)
│  │  └─ backup.js             # exportar/importar JSON (v15, fase A/F)
│  ├─ auth/
│  │  ├─ auth-local.js         # trava atual — será removida na fase C
│  │  └─ auth-supabase.js      # login real (fase C)
│  └─ ui/
│     ├─ state.js              # estado da tela (aba, semana, dia, filtros)
│     ├─ actions.js            # tabela data-action + ouvintes globais
│     ├─ sheet.js, toast.js
│     ├─ fields/               # date.js, time.js, tipo.js
│     └─ views/                # agenda.js, pacientes.js, empresas.js, tipos.js,
│                              # paciente.js, empresa.js, atendimento.js, relatorio.js,
│                              # menu.js, perfil.js, entrada.js
├─ tests/
│  ├─ recurrence.test.js       # a regra mais delicada (BACKEND §5.1)
│  ├─ billing.test.js          # totais realizado/previsto, sem valor, particulares
│  └─ validation.test.js       # dados hostis da auditoria
├─ supabase/
│  ├─ migrations/              # SQL versionado (hoje em backend/sql/)
│  └─ tests/rls_isolamento.sql # teste de 2 usuários
└─ docs/
   ├─ CONTEXT.md               # glossário do domínio (paciente, atendimento, série, ocorrência…)
   └─ adr/                     # uma decisão por arquivo (ex.: 0001-esquema-normalizado.md)
```

**Como continuar entregando um HTML único** enquanto o app roda no Claude: **[Proposta]** usar um empacotador (ex.: Vite com plugin de arquivo único, ou esbuild) que junta tudo num `index.html` para salvar em `versoes/`. Quando sair do Claude, o mesmo código é publicado separado, o que permite a CSP estrita. Ferramenta a confirmar quando o repositório existir.

**Ordem de extração (do mais seguro ao mais arriscado):** `core` → `domain/validation` → `domain/billing` → `domain/recurrence` (com testes antes) → `data/repository` + `repo-claude` → `ui/*` → `auth`.

---

## 5. Roteiro de mudanças **[Proposta]**

Cada etapa termina com uma versão salva em `versoes/` e o índice atualizado.

| Etapa | Entrega | Fecha | Depende de |
|---|---|---|---|
| **v15** | Exportar/Importar backup (JSON), fontes locais, correção de E1 a E5 | Auditoria D, I (backup); plano fase A | nada |
| **v16** | Código reorganizado nos módulos da seção 4, sem mudar comportamento; testes de recorrência, faturamento e validação | Auditoria K | v15; repositório criado pelo usuário |
| **v17** | Camada `data/repository` com `repo-claude` (mesmo comportamento) | prepara fase D | v16 |
| **v18** | Login Supabase (`auth-supabase`), remoção da trava local | Auditoria A, G; fase C | decisões 13 do BACKEND §11; config. do Auth no painel |
| **v19** | `repo-supabase`: visitas por mês, `updated_at`, sem espelho em texto puro, bloqueio por inatividade | Auditoria B, E, F, I; fase D | v17, v18 |
| **v20** | Importação do backup no Supabase com conferência de contagens e totais | fase F | v19 |
| Publicação | Host estático, cabeçalhos de segurança, CI, staging → produção | Auditoria C; fases E, G | v20; host escolhido |
| Depois | LGPD (política, consentimento, exportar/excluir conta, auditoria de acessos), PWA, notificações | Auditoria J; fases H, I | publicação |

Regra de ouro: **não mudar comportamento e estrutura na mesma versão.** Refatoração entra sozinha e é conferida contra a versão anterior.

---

## 5b. Roteiro depois da v17 (decidido em 24/11/2026)

A v17 reorganizou o código sem mudar comportamento; E1 a E7 foram corrigidos. A ordem abaixo põe as mudanças de esquema **antes** do uso offline, para não refazer a camada de dados duas vezes.

| Etapa | Entrega | Depende de |
|---|---|---|
| v18a ✅ | **Valor no histórico**: `visits.valor_snapshot`, gravado ao marcar como feito; o relatório usa o valor guardado nos feitos (BACKEND §11 item 1). **Feito em 24/11/2026**; migração aplicada antes do app | migração + app + testes antes |
| v18b ✅ | **Tipos ligados à lista**: `visits.service_type_id` e `recurrences.service_type_id`, migração dos textos atuais, cadastro de novos tipos (BACKEND §11 item 3). **Feito em 24/11/2026**; migração aplicada antes do app | v18a (mesma janela de migração) |
| v19 ✅ (código) | **Backup automático gratuito** (`backup/README.md`): GitHub Actions em repositório privado, role só de leitura, cifrado com `age`, restauração com conferência. **Pendente do usuário:** rodar `backup/assistente-backup.sh` e fazer o ensaio de restauração num projeto descartável | decisões do usuário: destino, guarda da chave, retenção |
| v20a ❌ desfeita | **Offline 1**: service worker, o app abre sem internet. Feita e **desfeita em 25/11/2026** (decisão do usuário: segurança e estabilidade). (só os arquivos do site ficam guardados; nenhum dado) | v18 |
| v20b ❌ desfeita | **Offline 2**: dados guardados no aparelho, leitura sem rede. Feita e **desfeita em 25/11/2026** (decisão do usuário: segurança e estabilidade).: cópia cifrada com PIN de 6 números (decisão do usuário, opção 2) | decisão do usuário sobre segurança no aparelho |
| v20c | ~~Offline 3: registrar sem rede~~ **cancelada em 25/11/2026** junto com a v20a/v20b. Uso sem internet fora do plano até nova decisão do usuário | — |

Cada mudança de comportamento: PR próprio, teste escrito antes (falhando pelo motivo certo), verificação de navegador e, quando mexer no banco, migração aplicada com cuidado e conferida.

## 6. Decisões em aberto que afetam a estrutura

Lista completa em `backend/BACKEND.md` §11. As que mudam a forma do código:

1. **Onde expandir recorrências** (cliente ou servidor) → define se `domain/recurrence.js` é a única implementação ou se vira função no Supabase.
2. **Valor no histórico** (`valor_snapshot` ao marcar feito) → muda `domain/billing.js` e a tabela `visits`.
3. **Tipo de atendimento como texto livre ou referência** → muda `service-types.js` e renomear tipos.
4. **Offline na primeira versão?** → se sim, `data/` ganha fila local cifrada.
5. **Empacotador e repositório** (GitHub privado? Vite/esbuild?) → necessário para a v16.
6. **Host estático** → define cabeçalhos e deploy (se for Vercel, há conector e skills disponíveis).

---

## 7. Regras de trabalho do projeto

1. Antes de mudar: ler este arquivo e o documento da frente (`BACKEND.md` para dados).
2. Mudança visual: usar a skill `frontend-design` (instrução do projeto).
3. Mudança de banco: nova migração em arquivo próprio, nunca editar a já aplicada; rodar os advisors e o teste de isolamento de 2 usuários.
4. Partir sempre da última versão de `versoes/`.
5. Toda mudança importante: salvar `versoes/vNN_AAAA-MM-DD_HHMM.html` e uma linha em `versoes/INDICE.md`.
6. Mexeu na regra de recorrência ou de faturamento: conferir os casos de BACKEND §5 (de preferência com teste automatizado).
7. Nada de estilo ou script inline novo (prepara a CSP).
8. Limites de campo vêm de um lugar só e batem com o banco.
9. Dados de exemplo (`ex: true`) nunca vão para o banco real.
10. Atualizar o histórico (seção 10) deste arquivo e as seções afetadas.

---

## 8. Skills recomendadas para as instruções do projeto

Disponíveis nesta conta (verificado em 18/11/2026). O catálogo extra de skills não retornou nada específico de segurança, LGPD ou PWA.

| Skill | Para quê neste projeto | Quando usar |
|---|---|---|
| `frontend-design` | Direção visual (já está nas instruções) | Qualquer mudança visual |
| `supabase:supabase` | Auth, RLS, supabase-js, Edge Functions, logs e erros do Supabase | Fases C, D, F e qualquer problema com o banco |
| `supabase:supabase-postgres-best-practices` | Tabelas, tipos de coluna, migrações, RLS e testes, índices | Toda nova migração ou mudança de esquema |
| `mattpocock-skills:grill-with-docs` | Entrevista para fechar um plano e já gerar `CONTEXT.md` e ADRs | Antes de cada etapa grande e para resolver a seção 6 |
| `mattpocock-skills:domain-modeling` | Manter o glossário (`CONTEXT.md`) e registrar decisões (ADR) | Quando surgir termo novo ou decisão |
| `mattpocock-skills:improve-codebase-architecture` | Varre o código e aponta onde separar módulos (relatório HTML) | Preparação da v16 |
| `mattpocock-skills:codebase-design` | Vocabulário de "módulos profundos" e interfaces | Desenho de `data/repository` e `domain/*` |
| `mattpocock-skills:tdd` | Testes antes do código | Recorrência, faturamento, validação, importação |
| `mattpocock-skills:diagnosing-bugs` | Investigação de bugs e lentidão | Quando algo quebrar |
| `mattpocock-skills:to-tickets` | Quebrar uma etapa em tarefas com dependências | Início de cada versão |
| `mattpocock-skills:code-review` | Revisão contra padrões e contra o pedido | Antes de salvar versão (precisa de repositório git) |
| `dataviz` | Gráficos consistentes | Se o relatório de faturamento ganhar gráficos |
| `vercel:deploy`, `vercel:env-vars`, `vercel:vercel-firewall` | Publicação, segredos, proteção | Só se o host escolhido for a Vercel |

Observação: várias skills `mattpocock-skills:*` assumem um repositório git e, algumas, um rastreador de tarefas (`setup-matt-pocock-skills` configura isso uma vez). Até o repositório existir, elas funcionam parcialmente (entrevista e documentos sim; revisão por diff não).

### Texto sugerido para colar nas instruções do projeto

```
- Antes de qualquer mudança de estrutura ou funcionalidade, leia planejamento/ESTRUTURA_BASE.md; ao terminar, atualize o histórico dele.
- Ao desenvolver ou alterar a parte visual, use sempre a skill frontend-design.
- Para back-end, use backend/BACKEND.md como base e as skills supabase:supabase e supabase:supabase-postgres-best-practices em qualquer mudança de banco, login, RLS ou migração.
- Antes de uma mudança grande, use mattpocock-skills:grill-with-docs para fechar o plano e registrar decisões; depois mattpocock-skills:to-tickets para dividir em tarefas.
- Mudanças nas regras de recorrência, faturamento, validação ou importação: use mattpocock-skills:tdd.
- Ao investigar erro ou lentidão, use mattpocock-skills:diagnosing-bugs.
- Não misture refatoração e mudança de comportamento na mesma versão.
- A cada mudança importante, salve a cópia em versoes/ com número, data e hora e atualize versoes/INDICE.md.
```

---

## 9. Riscos e limitações conhecidos

- A auditoria v14 usou banco simulado: gravação real, dois aparelhos e celular real **não foram testados**.
- ~~O app ainda não fala com o Supabase~~ (resolvido na v15, publicada e testada pelo usuário no celular em 18/11/2026). Dois aparelhos ao mesmo tempo continuam sem teste.
- Os problemas E1 a E5 vêm de leitura do código; E1 precisa ser conferido visualmente.
- Sem repositório, não há histórico de diff: a única cópia de segurança do código são as versões em `versoes/`.
- LGPD: dados de saúde são sensíveis; validar com profissional de proteção de dados antes de publicar (não sou advogado).

---

## 10. Histórico deste documento

| Data | Mudança |
|---|---|
| 04/12/2026 | (Claude Code) **S1, S3 e S5: teste automático de segurança** (`fonte-e-ferramentas/testes/seguranca.sh` + `seguranca.py`). Modo sem chave (padrão, não cria nada): cabeçalhos da produção contra o `vercel.json`, T4 (banco sem login) e política de senha do servidor; na produção, 51 OK, 0 falhas, contagem do banco igual antes e depois. Modo com a chave secreta (só o dono, tarefa V9): duas contas descartáveis já confirmadas, T5, T7, validade do token (S5), limpeza com `excluir_minha_conta` e contagem final igual à inicial; ensaiado no Supabase local em Docker (139 OK; 5 de 7 sabotagens acusadas, e as 2 restantes não são exploráveis pela API, como mostrou a 7ª). S3 feita sem criar conta: o servidor exige 8 caracteres com as 4 classes. Roteiro do painel para a validade do token (V2). |
| 04/12/2026 | (Claude Code) **S4: auditoria dos cabeçalhos da produção** (tabela em `seguranca/AUDITORIA_2026-11-16.md`). Faltavam `Cross-Origin-Resource-Policy` (agora `same-origin`) e recursos no `Permissions-Policy` (agora também nega bluetooth, serial, hid, midi, sensores de movimento, captura de tela, detecção de inatividade e realidade virtual; copiar continua liberado). `browsing-topics` ficou de fora porque o Chromium 159 não reconhece mais o nome e avisa no console. `unit/cabecalhos.test.mjs` ganhou a lista de verificação (escrita antes, falhando pelo motivo certo; 7 de 7 mutações detectadas). Marcador do `index.html`: `1ff476b89759`. |
| 04/12/2026 | (Claude Code) **S2: teste que impede endereço externo novo sem registro** (`unit/enderecos-externos.test.mjs`). Varre `site/src`, `site/*.js` e `site/*.html` atrás de `http(s)://`, `ws(s)://` e `//dominio` e falha se aparecer um fora do `connect-src` da CSP do `vercel.json` (Supabase e ViaCEP) ou da lista de exceções do próprio teste (nome do padrão SVG e o link "abrir no mapa" do Google, cada um preso ao seu arquivo). Também falha se a CSP liberar um servidor que o código não usa e se uma exceção não aparecer mais no arquivo. 6 de 6 mutações detectadas (fetch para endereço fictício, `//cdn...`, link do mapa em outro arquivo, ViaCEP tirado da CSP, servidor sobrando na CSP, `viacep.com.br.evil...`). |
| 04/12/2026 | (Claude Code) **Quadro de tarefas pendentes** (`planejamento/TAREFAS_PENDENTES.md`), pedido do usuário: levantar o que falta e distribuir entre as sessões, perguntando só nos casos essenciais. Levantamento: backup automático conferido (8 execuções seguidas com sucesso no repositório privado, 26/11 a 04/12); sem verificação automática (CI) no GitHub; último snapshot em `versoes/` é de 25/11; §11 do BACKEND com itens que já têm resposta de fato. Quatro frentes (Dados e backup, Segurança, Interface, Qualidade e documentação) mais a lista do que só o usuário pode fazer. **Testes em paralelo:** `CUIDAR_PORTA_BASE` (site = base, Supabase simulado = base+1, ViaCEP simulado = base+2; padrão 8765) para sessões não se atrapalharem; cada execução do `rodar_testes.sh` tem a própria pasta de resultados (antes duas execuções podiam ler o resultado uma da outra); o executor espera os servidores simulados responderem (antes um `sleep` fixo, que falhou 1 vez em 3). Verificado: duas baterias completas ao mesmo tempo (base padrão e 9100), passando juntas. Achado: 2 falhas intermitentes em cerca de 8 rodadas, no primeiro carregamento de uma página de teste (tarefa Q2 do quadro). |
| 02/12/2026 | (Claude Code) **Correção: busca de CEP falhava em quem já tinha aberto o site (cópia velha da política de segurança)**. Achado a partir de um relato do usuário (CEP 74893-230 dava "não foi possível buscar"): o ViaCEP respondia normalmente, o problema era do navegador. O `index.html` não mudou entre as versões (só os cabeçalhos do `vercel.json`: a política de segurança ganhou o ViaCEP); o servidor responde 304 "não mudou" **sem** o cabeçalho de segurança, e o navegador continua com a política antiga que guardou, que bloqueia o ViaCEP (nem o F5 resolve). Reproduzido num experimento com cache de verdade (Edge): 1ª visita bloqueada, 2ª visita e F5 continuam bloqueadas; com o ETag da página novo, a política nova vale. Correções: (1) a página principal passa a vir sempre completa (`Cache-Control: no-store` para "/"); (2) `index.html` ganhou o marcador `<!-- politica-de-seguranca: ... -->` e um teste (`unit/cabecalhos.test.mjs`) exige que ele acompanhe os cabeçalhos do `vercel.json`, então mudou o `vercel.json`, a página muda e o ETag muda junto; (3) se a busca de CEP for bloqueada pela política da página, o aviso agora diz isso e manda recarregar (Ctrl+Shift+R), em vez de "falta de conexão" (`data/cep.js` ouve `securitypolicyviolation`). **Regra daqui em diante: mexeu nos cabeçalhos do `vercel.json`, troque o marcador do `index.html` (o teste mostra o valor).** Testes antes do código: `unit/cabecalhos` (3) e `unit/cep` (+1) falhavam; `t13.py` (42, com o ViaCEP simulado na porta 8767 para poder bloqueá-lo); bateria completa sem falhas; 8 de 8 mutações detectadas. |
| 02/12/2026 | (Claude Code) **CEP no cadastro do paciente** (pedido do usuário). Caixa "CEP" acima de "Rua e número": máscara 00000-000; ao completar 8 dígitos, consulta o ViaCEP e preenche rua (com vírgula, cursor no fim para o número) e bairro. Regras: nunca apaga o que a pessoa escreveu (só preenche caixa vazia ou que ainda tem o que a busca anterior pôs); resposta de um CEP antigo que chega atrasada é descartada; CEP que não existe, CEP da cidade inteira e serviço fora do ar só mostram um aviso e não travam o cadastro (ao sair da caixa tenta de novo se foi falta de conexão); tempo limite de 8 s. **O CEP é guardado** (decisão do usuário, depois da primeira versão que não guardava): coluna nova `patients.cep` (migração `2026-12-02_cep_paciente.sql`, texto, padrão vazio, só aceita vazio ou 00000-000), que **vai antes do app**; o CEP aparece na ficha do paciente e do atendimento, no link do mapa e ao copiar o endereço (ajuda o mapa a achar a cidade certa); CEP guardado não dispara busca ao abrir o cadastro; CEP incompleto é recusado ao salvar. Privacidade: só o CEP sai do app para o ViaCEP (nenhum nome, telefone ou outro dado; sem cookie e sem a página de origem); a resposta é tratada como texto puro, nunca HTML. CSP: `connect-src` ganhou `https://viacep.com.br`. Arquivos novos: `src/core/cep.js` e `src/data/cep.js`. Testes antes do código: `unit/cep.test.mjs` (15), `unit/validation` e `unit/rows` atualizados, `ensaio-cep-paciente.sh` (16, PostgreSQL 17; sabotagem detectada), `t13.py` (39, com ViaCEP simulado no harness); `ensaio-local.sh` do backup 32/32 com a coluna restaurada idêntica; bateria completa sem falhas; mutações detectadas (três só depois de reforçar os testes: recarregar a página, apagar um número do CEP e letra misturada ao CEP). |
| 30/11/2026 | (Claude Code) **Contato da empresa em duas caixas** (opção 2 do pedido do usuário sobre as caixas de preenchimento). "Contato" (nome e telefone num campo só) virou "Nome do contato" (`companies.contato`, que já existia) e "Telefone do contato" (`companies.contato_tel`, coluna nova, texto, padrão vazio, até 60 caracteres), com a mesma máscara, a mesma conferência de DDD e o mesmo cuidado com texto antigo dos telefones do paciente. A ficha da empresa mostra e copia "nome, telefone". Migração `2026-11-30_contato_telefone_empresa.sql`: cria a coluna e, nos contatos existentes que **terminam** em telefone com DDD (10 ou 11 dígitos, com ou sem +55), separa o telefone (formatado) do nome; o que não termina em telefone com DDD fica **inteiro** em `contato`, sem perder caractere. No banco real, 3 de 3 contatos seriam separados (conferido só por contagem, sem gravar). Ordem: **migração antes do app** (o app novo pede a coluna; o app antigo continua funcionando com ela). Testes antes do código: `ensaio-contato-empresa.sh` (18, PostgreSQL 17; 3 sabotagens detectadas), `unit/rows` e `unit/sync` atualizados, `unit/validation` (+1), `t12.py` (18); `ensaio-local.sh` do backup 32/32 com a coluna nova restaurada idêntica; bateria completa sem falhas; 8 de 8 mutações detectadas (duas só depois de reforçar os testes: recarregar a página e a limpeza do campo na validação). Achado no caminho: em celular de 320 px o telefone mais longo ficava 2 px maior que a caixa (também no telefone do responsável do paciente, que já existia); em telas abaixo de 360 px, nome e telefone agora ficam um embaixo do outro (`.two.tels`). |
| 30/11/2026 | (Claude Code) **Caixas de preenchimento adequadas ao tipo de dado** (pedido do usuário; revisão de todas as caixas). Telefone do paciente, do responsável e do perfil: formata enquanto digita como (DD) NNNNN-NNNN ou (DD) NNNN-NNNN, aceita número colado com +55 e recusa ao salvar o que não tiver DDD e 8 ou 9 dígitos; telefone antigo escrito de outro jeito aparece como está e não trava o cadastro se não for mexido (`src/core/telefone.js`). Valor por atendimento e valor padrão: ao sair do campo, 150 vira 150,00. Nomes, rua, bairro e cidade: teclado do celular começa com maiúscula; registro profissional, em maiúsculas. Data e hora já tinham máscara; e-mail e senha já estavam certos. Fora: o "Contato" da empresa (nome e telefone num campo só) exigiria mudar o banco. Testes antes do código: `unit/telefone.test.mjs` (5) e `t11.py` (26) falhavam; bateria completa sem falhas; 10 de 10 mutações detectadas. |
| 25/11/2026 | (Claude Code) **Menu > Atendimentos abre como folha** (pedido do usuário: era o único item do menu que trocava a tela inteira). A lista de tipos passou da aba `tipos` (removida de `views.js`) para `openTipos()` em `forms.js`, com "Novo tipo" e "Voltar ao menu"; criar, renomear, voltar e excluir um tipo retornam à lista, e a tela de fundo e a barra de baixo não mudam. Testes: `t10.py` novo (15; falhava antes), `t2.py` e `t5.py` ajustados à folha; bateria completa sem falhas; 5 de 5 mutações detectadas. |
| 25/11/2026 | (Claude Code) **Uso sem internet desfeito (v20a e v20b)**, por decisão do usuário (segurança e estabilidade), antes da v20c. Código e testes revertidos (`git revert` dos merges #32 e #31): o site voltou a ser idêntico ao de depois do #28. Para limpar os aparelhos que já tinham a versão antiga: `sw.js` de limpeza (apaga o cache e se desinstala; não responde nada) e, no `app.js`, remoção do service worker, do cache e da cópia cifrada do PIN (IndexedDB) ao abrir. CSP voltou a `connect-src` só com o Supabase. Migração `2026-11-25_remove_segredo_do_aparelho.sql` (DROP da função e da tabela de segredos) para o usuário aplicar no SQL Editor **depois** do merge. `restaurar.sh` mantido como no repositório privado (trata a tabela e a função como opcionais). Testes: `t8.py` refeito (9: aparelho com o SW antigo, cache e cópia do PIN fica limpo; sem internet o app não abre; quem nunca teve a versão antiga não ganha SW) e `unit/sem-offline.test.mjs` (6); controles: sem a limpeza do `app.js` a cópia do PIN fica (detectado), sem nenhuma limpeza 4 falhas; `ensaio-local.sh` 32/32; remoção ensaiada no PostgreSQL 17 (13/13). PR #33 (barra do modo sem internet) fechado sem merge. |
| 25/11/2026 | (Claude Code) **v20b: consultar sem internet com PIN** (mudança de comportamento, PR próprio). Decisões do usuário: PIN de 6 números; 5 erros seguidos apagam a cópia do aparelho; com internet não pede PIN; trava após 15 minutos sem uso. `src/data/cofre.js` (só criptografia): dados cifrados com chave aleatória AES-GCM presa ao id da conta; a chave fica trancada pelo PIN (PBKDF2-SHA256, 600 mil rodadas) e pelo segredo da conta no servidor (HKDF). `src/app/aparelho.js` guarda cofre e cópia no IndexedDB e atualiza a cópia depois de carregar e de cada gravação. Sem internet, o app pede o PIN e abre só para consulta (alteração é desfeita com aviso; botão de adicionar some); a internet voltando, sai sozinho do modo. Sair (botão), excluir a conta, desativar, 5 erros e conta diferente apagam a cópia; saídas automáticas não. Migração `2026-11-25_segredo_do_aparelho.sql` (tabela fechada + função `segredo_do_aparelho()`) **aplicada pelo conector antes do app** e conferida. `restaurar.sh` devolve a execução da função e mantém a tabela fechada (`ensaio-local.sh` 35/35, 2 sabotagens detectadas); **a cópia do `restaurar.sh` no repositório privado precisa ser atualizada**. Testes antes do código: `unit/cofre.test.mjs` (15), `ensaio-segredo-aparelho.sh` (11, sabotagem detectada), `t9.py` (36); bateria completa sem falhas; 17 de 17 mutações detectadas (uma só depois de reforçar o teste da trava: ele não via dados que ficavam escondidos na página). Limite: um PIN de 6 números não resiste a quem extrai os arquivos do aparelho; a tela de ativação pede o bloqueio de tela do celular. |
| 25/11/2026 | (Claude Code) **v20a: o app abre sem internet** (mudança de comportamento, PR próprio). `site/sw.js` guarda só os arquivos do próprio site (código, estilos, fontes, ícone, manifesto) e **nunca** pedidos de outro endereço: os dados do Supabase não ficam no aparelho (isso é a v20b, que depende da decisão do usuário sobre segurança no aparelho). Com internet busca sempre a versão nova e atualiza o guardado; o guardado só é usado quando a rede falha (sem mistura de versões). Na tela "Sem conexão", o app tenta de novo sozinho quando a internet volta. CSP: `connect-src` ganhou `'self'` (sem isso o service worker não instala); `sw.js` com `Cache-Control: no-cache`. Testes antes do código: `t8.py` (12) e `unit/sw.test.mjs` (7, inclui a lista do SW igual aos arquivos do site) falhavam; depois 179 unitários + 59 + 13 + 16 + 32 + 20 + 12 sem falhas; 7 de 8 mutações detectadas (a 8ª é equivalente). |
| 25/11/2026 | (Claude Code) **Configurações, parte 2: excluir minha conta** (LGPD, direito de eliminação; PR próprio). Migração `2026-11-25_excluir_minha_conta.sql`: função `public.excluir_minha_conta()` (security definer, sem parâmetro, apaga só `auth.uid()`; cascata leva as 7 tabelas e as sessões) que **exige login com senha nos últimos 10 minutos** (claim `amr` do JWT). O app pede a senha e a palavra EXCLUIR, grava o que estiver pendente, confirma a senha, chama a função e apaga tudo do app no aparelho. Testes antes do código: ensaio em PostgreSQL 17 (12 verificações, 2 sabotagens detectadas), `t7.py` (19) e bateria completa sem falhas; 6 de 6 mutações detectadas. Banco real conferido (só leitura): o dono da função pode apagar em `auth.users` e todas as chaves estrangeiras são em cascata. **A migração tem de ser aplicada pelo usuário no SQL Editor** (o conector recusa `DELETE`), antes do merge. Ao juntar com a `main` (opção C do backup): a tela de exclusão não oferece mais baixar backup e avisa que as cópias automáticas expiram em até 30 dias; o `restaurar.sh` passou a devolver a execução de `excluir_minha_conta` ao usuário logado (antes, uma restauração deixaria a exclusão de conta sem funcionar) e confere isso; `ensaio-local.sh` 32 de 32, com controle de sabotagem detectado. **A cópia do `restaurar.sh` no repositório privado precisa ser atualizada.** |
| 25/11/2026 | (Claude Code) **Configurações, parte 1** (Menu > Configurações deixa de ser "Em breve"; mudança de comportamento, PR próprio). (1) **Esconder dados de saúde**, só neste aparelho (`localStorage` `cuidar-em-casa:ocultar-saude`), desligado por padrão: condições, medicamentos e o nome da alergia ficam cobertos na ficha do paciente e do atendimento até tocar em Mostrar; o aviso vermelho de que existe alergia continua (segurança do paciente). (2) **Apagar dados de exemplo** também pelas Configurações, com confirmação. Testes antes do código: novo `t6.py` (32 verificações) falhava; depois 172 unitários + 59 + 54 + 13 + 16 + 32 sem falhas; 8 de 8 mutações detectadas. |
| 25/11/2026 | (Claude Code) **Opção C do backup, completa:** o app não oferece mais "Baixar backup (JSON)" nem "Restaurar backup (JSON)" (decisão do usuário: ainda não há usuários, então não há arquivo antigo a restaurar). Saíram `ui/backup.js` (exportar/importar), as ações `backup`, `import-pick` e `import-confirm`, o `<input type=file>` e a suíte de navegador `t3.py`; `app.js` deixou de importar o módulo. A tela "Seus dados" só informa o backup automático diário (`backup/README.md`), validado com restauração real em 25/11/2026. 172 unitários e 3 suítes de navegador passam. Cópia em `versoes/v19_2026-11-25_1900_site/`. As seções 5 e 7 que falam de "backup JSON" descrevem o que existiu até a v18. |
| 24/11/2026 | (Claude Code) **v19: backup automático sem plano pago** (pasta `backup/`, nenhum arquivo do site mudou). Agendador diário (GitHub Actions) num repositório **privado** (o do projeto é público), role `backup_ro` só de leitura pelo Session pooler, `pg_dump` do schema public + lista de usuários, conferência de integridade, cifra `age` (chave privada só com o usuário), retenção de 30 dias, `restaurar.sh` que recusa destino não vazio e recria contas (senha via "Esqueci a senha"). Assistente interativo `assistente-backup.sh` (9 etapas). Verificado: ensaio em PostgreSQL 17 com as migrações reais (30 verificações), simulação do assistente com ferramentas falsas (29), shellcheck e actionlint, role testada no banco real em transação desfeita, sabotagens detectadas. **Não verificado:** conexão do GitHub pelo pooler, primeiro backup real e restauração num Supabase real (etapa 9 do assistente). |
| 24/11/2026 19:09 | (Claude Code) **v18b: tipos ligados à lista — v18 fechada** (`versoes/v18_2026-11-24_1909_site/`). Mudança de comportamento, PR próprio. Olhado antes: a outra sessão (PRs #18 a #20, só interface) não mexeu em tipos; a opção de cadastrar tipos já existia (Menu > Atendimentos > Tipo, e "Criar novo tipo" no formulário). Achados que moldaram o desenho: renomear apagava a linha do tipo e criava outra com id novo (com a ligação isso soltaria tudo), e `service_types` era gravada por último (agora vem antes de visits e recurrences). Atendimento e recorrência guardam id **e** nome (excluir tipo continua mantendo o nome). Migração `tipo_ligado_a_lista` ensaiada em transação com rollback e aplicada antes do app. Testes antes do código: 3 arquivos falhavam por módulo inexistente; depois 172 unitários + 59 + 54 + 13 + 16 (novo `t5.py`) sem falhas; 16 de 16 mutações detectadas; com o site antigo o `t5` falha em 6. Defeitos que os testes acharam no meu código e foram corrigidos antes do PR: leitura usava um nome antes de defini-lo; `emptySnap` com ordem fixa; renomear/excluir só pela grafia exata deixava um tipo fantasma. |
| 24/11/2026 | (Claude Code) **v18a: valor no histórico** (mudança de comportamento, PR próprio). Migração `valor_snapshot_em_visits` aplicada no banco **antes** do app (um app novo sem a coluna no banco nem abre os dados: confirmado no teste). `domain/visit.js` guarda o valor ao marcar como feito e apaga ao sair de feito; relatório usa o valor guardado nos feitos; `numOrNull` passou a recusar lista e booleano (antes `[]` virava 0). Testes antes do código: 12 falhavam; depois 153 unitários + 57 + 54 + 13 (novo `t4.py`) sem falhas; 14 de 15 mutações detectadas (a 15ª é equivalente); com a ação antiga o `t4` falha em 5. Cópia `versoes/v18_*` será salva ao fechar a v18 (com a v18b). |
| 24/11/2026 | (Claude Code) **Decisões do usuário** sobre BACKEND §11 itens 1, 3 e 6 (valor no histórico ao marcar feito; tipos ligados à lista; offline necessário) e pedido de backup automático sem plano pago. Levantamento em `backend/BACKUP_SEM_PLANO_PAGO.md` (achado: o repositório do projeto é público, então nenhum backup pode ir para ele). Roteiro novo na seção 5b. |
| 24/11/2026 | (Claude Code) **E6 corrigido** (mudança de comportamento, PR próprio): valor em reais aceita ponto de milhar sem vírgula e recusa negativo e valor de 1 bilhão para cima. 2 unitários e 2 verificações de navegador falhavam antes; depois, 134 + 57 + 54 sem falhas. |
| 24/11/2026 | (Claude Code) **E7 corrigido** (mudança de comportamento, PR próprio): campos opcionais recusados pelo validador não voltam mais como "campo extra". Testes antes da correção: 4 unitários e 7 verificações de navegador falhavam; depois, 132 unitários + 57 + 52 sem falhas. |
| 24/11/2026 11:35 | (Claude Code) **v17 parte 4 — v17 fechada** (`versoes/v17_2026-11-24_1135_site/`). O resto do `app.js` (telas, formulários, ações, conta, gravação) foi dividido em `src/app/*` e `src/ui/*` por um **gerador** que não reescreve código: move cada declaração para o arquivo da sua área, troca por `st.X` só as referências (pelo mapa de escopos) às 13 variáveis que mais de uma área altera, e escreve import/export exatos. Provas: os 22 586 tokens do código antigo são idênticos aos dos módulos (sem import/export e sem o prefixo `st.`); a ordem dos 26 ouvintes de evento é a mesma da `main` (controle que troca dois de lugar: acusa); suíte 131 + 57 + 44 sem falhas; lint 0 erros. O `rodar_testes.sh` passou a trocar o endereço do Supabase em **todos** os arquivos (estava só no `app.js`; o primeiro teste da parte 4 tentou o Supabase real e a CSP bloqueou — conferido no banco: nenhuma conta criada) e para se sobrar algum. |
| 24/11/2026 | (Claude Code) **v17 parte 3b** (sem mudar comportamento): `site/src/data/supabase.js` (`createClient`, `errMsg`, `readHashSession`, `nowSec`): login, sessão e renovação do token fora do `app.js` (1607 → 1505 linhas; eram 1953 no início da v17). `fetch`, armazenamento e relógio entram como argumento. A sessão passa a morar no cliente: no `app.js`, `ses` virou `SB.ses` (leitura) e `SB.setSession(...)` (as 2 atribuições do fluxo de entrada por link/sessão guardada); o lint (`no-undef`) confere que nenhum uso ficou para trás. +22 unitários (total 131); 21 mutações, todas detectadas. Verificação extra, não commitada: 600 roteiros aleatórios, 6965 comparações antigo × novo (2139 chamadas de rede, 446 renovações de token, 1099 sessões encerradas, falhas de rede e de armazenamento), 0 diferenças; controle (limite de renovação 59 s em vez de 60): 41. O primeiro controle não pegava a fronteira de 60 s: roteiros foram refeitos para começar a sessão perto dela. **A parte 4 (telas e `main.js`) é a última da v17.** |
| 24/11/2026 | (Claude Code) **v17 parte 3a** (sem mudar comportamento): `site/src/data/rows.js` (estado ↔ linhas do Supabase: `desiredRows`, `rowsToRaw`, `dbId`, `profRow`) e `site/src/data/sync.js` (`planSync`, `pushAll`, lotes e ordem de envio) extraídos do `app.js` (1721 → 1607 linhas); no `app.js` ficam wrappers que ligam ao `S`, à sessão e à `api`. +29 unitários (total 109), com teste de **ida e volta** (estado → linhas → estado, 200 estados) e de falha no meio do envio; 21 mutações, todas detectadas. Verificação extra, não commitada: 300 estados, 4414 comparações antigo × novo (inclui 1932 chamadas de rede, 107 falhas injetadas e retomada, 22 934 linhas carregadas com paginação), 0 diferenças; controle com o antigo estragado: 570. **Falta a 3b** (cliente HTTP e sessão, hoje atribuída de fora em `entrarComSessao`/recuperação de senha) e a parte 4 (telas). |
| 24/11/2026 | (Claude Code) **v17 parte 2** (sem mudar comportamento): `domain/queries.js`, `domain/recurrence.js` e `domain/billing.js` extraídos do `app.js` (1829 → 1721 linhas). As funções passam a receber o estado (`S`) e o "agora" como argumento; no `app.js` ficam *wrappers* finos que só ligam ao `S` e ao `ui`, então nenhum ponto de chamada mudou. `nowKey` aceita data opcional; `pl` foi para `core/text.js` (o `plural` duplicado do backup saiu). Testes: +36 unitários (`recurrence.test.mjs`, `billing.test.mjs`; total 80), escritos antes do código e conferidos por mutação (as 17 mutações reais derrubam teste; o único sobrevivente é equivalente). Verificação extra, não commitada: 600 estados aleatórios, 65 593 comparações entre o código de `afc427a` e o novo, 0 diferenças (controle com o antigo estragado: 544). Falta: `data/` e `ui/` (partes 3 e 4). |
| 23/11/2026 | (Claude Code) **v17 parte 1** (só reorganização, sem mudar comportamento): `app.js` vira módulo ES (`<script type="module">`) e perde 1 camada (IIFE); nascem `site/src/core/{limits,dates,text,money,ids}.js` e `site/src/domain/validation.js`, recortados sem reescrever. Testes: 44 unitários (`testes/unit`, `node --test`, conferidos por mutação) + 101 de navegador, todos passando; `testes/lint.sh` (ESLint `no-undef`) pega import esquecido. Achados E6 e E7 na seção 3.3. Próximas partes: recurrence+billing, data, ui. |
| 23/11/2026 19:10 | (Claude Code) Deploy automático **voltou** (usuário reconectou o Git na Vercel; o merge do PR #8 gerou deploy sozinho). A correção de 18:30 abaixo vale só para o período PR #2 a #7. |
| 23/11/2026 18:30 | (Claude Code) v16 publicada em produção por redeploy manual. **Correção:** a frase "deploy automático a cada merge na `main`" (seções 2 e histórico de 18/11) não se confirmou; ver `LEIA-ME_HANDOFF.md`. |
| 23/11/2026 17:54 | (Claude Code) **v16 fechada** (`versoes/v16_2026-11-23_1754_site/`). Parte 3: restaurar backup JSON no Perfil (`planImport`/`applyImport` em `app.js`), com ids calculados por conta, contagem de itens ignorados/ajustados/descartados antes de confirmar, e baixar backup sem exemplos. Testes novos em `testes/t3.py` (44 verificações). Próxima etapa do roteiro: v17 (reorganizar em módulos, sem mudar comportamento). |
| 23/11/2026 | (Claude Code) v16 parte 2: fontes Bricolage Grotesque e Figtree hospedadas em `site/fonts/` (latin e latin-ext, woff2, 138 KB no total); removidos os links do Google Fonts; CSP `font-src 'self'`, sem `fonts.googleapis.com`; cache longo em `/fonts/`. Fecha a auditoria D. Falta o backup JSON para fechar a v16. |
| 23/11/2026 | (Claude Code) v16 parte 1: E1 a E5 corrigidos no `site/` (edição direta; `build_site.py` não é mais a fonte). Testes de navegador rodam no Windows. Fontes locais e backup JSON entraram nas partes 2 e 3. |
| 18/11/2026 16:51 | (Claude Code) Host escolhido: Vercel, ligada ao GitHub (deploy automático da `main`). Site no ar e testado pelo usuário no celular. Seção 2 atualizada. |
| 18/11/2026 16:13 | (Claude Code) v15 salva como pasta `versoes/v15_2026-11-18_1613_site/`: site independente com Supabase Auth e dados no esquema normalizado. A numeração do roteiro (seção 5) passa a contar a partir da v16. Testes em `fonte-e-ferramentas/testes/` (rodar com `rodar_testes.sh`). |
| 18/11/2026 14:38 | Criação a partir de `BACKEND.md`, `PLANO_SUPABASE.md`, `AUDITORIA_2026-11-16.md`, `INDICE.md`, SQL de 18/11 e código da v14. Mapa do código, problemas E1–E5, estrutura alvo, roteiro v15–v20, regras de trabalho e skills recomendadas. |
