#!/usr/bin/env bash
# Ensaio da migracao 2026-11-30_contato_telefone_empresa.sql num PostgreSQL 17 descartavel (Docker), com as migracoes reais do projeto.
# Nao toca no Supabase. Confere: a coluna nova existe com valor padrao vazio (o app antigo continua funcionando); os contatos
# que terminam em telefone com DDD sao separados em nome + telefone formatado; o que nao da para separar fica INTEIRO no nome;
# nenhum contato perde caractere nenhum; rodar duas vezes nao muda nada.
# Uso: fonte-e-ferramentas/testes/ensaio-contato-empresa.sh   (precisa do Docker)
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"; SQL="$AQUI/../../backend/sql"
C="ensaio-contato-$$"; OK=0; FALHA=0
trap 'docker rm -f "$C" >/dev/null 2>&1 || true' EXIT
verifica() { local d="$1"; shift; if "$@" >/dev/null 2>&1; then OK=$((OK+1)); echo "  OK     $d"; else FALHA=$((FALHA+1)); echo "  FALHA  $d"; fi; }
q() { docker exec -i "$C" psql -U postgres -X -At -v ON_ERROR_STOP=1 "$@"; }
docker run -d --name "$C" -e POSTGRES_PASSWORD=ensaio postgres:17 >/dev/null
for _ in $(seq 1 40); do q -c "select 1" >/dev/null 2>&1 && break; sleep 1; done
q -q <<'SQL'
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema if not exists extensions; create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}', created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
SQL
ANTES=( "$SQL"/2026-11-17/2026*.sql "$SQL/2026-11-18_migracoes_aplicadas.sql" "$SQL/2026-11-18_remove_site_stage.sql" "$SQL/2026-11-24_valor_snapshot.sql" "$SQL/2026-11-24_tipo_ligado.sql" "$SQL/2026-11-24_permissoes_minimas_e_datas_protegidas.sql" "$SQL/2026-11-25_limite_de_registros_por_conta.sql" "$SQL/2026-11-25_excluir_minha_conta.sql" )
for f in "${ANTES[@]}"; do q -q < "$f" >/dev/null || { echo "ERRO ao aplicar $(basename "$f")"; exit 1; }; done
U=aaaaaaaa-0000-4000-8000-00000000000a
q -q -c "insert into auth.users (id, email) values ('$U','ana@ensaio.test')"
# contatos como as pessoas escrevem (id numerado de 1 a N na ordem abaixo)
CASOS=(
  'Marcos, (11) 3000-0101'
  'Dra. Paula (11) 98765-4321'
  'Renata - 11 3000 0303'
  '(21) 99876-5432'
  '+55 31 98888-7777'
  'Unidade 2, Marcos 11 3000-0101'
  'ligar a tarde, falar com Jose'
  'Marcos 3000-0101'
  'Marcos, 11 9999'
  ''
  'Setor 12 / ramal 345'
  'Paula: 5511987654321'
)
i=0; for c in "${CASOS[@]}"; do i=$((i+1)); q -q -c "insert into public.companies (id, user_id, nome, contato) values ('c0000000-0000-4000-8000-0000000000$(printf '%02d' $i)', '$U', 'Emp $i', \$\$ $c \$\$)" ; done
q -q -c "update public.companies set contato = btrim(contato)"
antes_tudo=$(q -c "select string_agg(regexp_replace(contato, '\D', '', 'g'), '|' order by nome) from public.companies")
MIG="$SQL/2026-11-30_contato_telefone_empresa.sql"
[[ -f "$MIG" ]] && q -q < "$MIG" >/dev/null || { echo "  FALHA  a migracao nao existe ou nao rodou: $MIG"; echo; echo "== Resultado: 0 OK, 1 falhas"; exit 1; }

nome() { q -c "select contato from public.companies where nome = 'Emp $1'"; }
tel()  { q -c "select contato_tel from public.companies where nome = 'Emp $1'"; }
echo "== coluna"
verifica "a coluna contato_tel existe, texto, nao nula, padrao vazio" test "$(q -c "select data_type||'|'||is_nullable||'|'||column_default from information_schema.columns where table_schema='public' and table_name='companies' and column_name='contato_tel'")" = "text|NO|''::text"
verifica "linha nova sem informar a coluna (app antigo) entra com telefone vazio" bash -c "$(declare -f q); C='$C'; q -c \"insert into public.companies (user_id, nome) values ('$U','Antigo'); select contato_tel = '' from public.companies where nome='Antigo'\" | tail -1 | grep -q '^t$'"
verifica "o limite de 60 caracteres vale" bash -c "! docker exec -i '$C' psql -U postgres -X -v ON_ERROR_STOP=1 -c \"insert into public.companies (user_id, nome, contato_tel) values ('$U','Longo', repeat('1', 61))\""
echo "== separacao dos contatos existentes"
verifica "'Marcos, (11) 3000-0101' vira nome Marcos + (11) 3000-0101" test "$(nome 1)|$(tel 1)" = "Marcos|(11) 3000-0101"
verifica "'Dra. Paula (11) 98765-4321' vira nome Dra. Paula + (11) 98765-4321" test "$(nome 2)|$(tel 2)" = "Dra. Paula|(11) 98765-4321"
verifica "'Renata - 11 3000 0303' vira Renata + (11) 3000-0303" test "$(nome 3)|$(tel 3)" = "Renata|(11) 3000-0303"
verifica "so telefone: nome vazio + (21) 99876-5432" test "$(nome 4)|$(tel 4)" = "|(21) 99876-5432"
verifica "'+55 31 98888-7777' perde o +55 e vira (31) 98888-7777" test "$(nome 5)|$(tel 5)" = "|(31) 98888-7777"
verifica "numero no fim, texto antes com digito: 'Unidade 2, Marcos' + (11) 3000-0101" test "$(nome 6)|$(tel 6)" = "Unidade 2, Marcos|(11) 3000-0101"
verifica "sem telefone: fica inteiro no nome" test "$(nome 7)|$(tel 7)" = "ligar a tarde, falar com Jose|"
verifica "numero sem DDD (8 digitos) NAO e separado: fica inteiro no nome" test "$(nome 8)|$(tel 8)" = "Marcos 3000-0101|"
verifica "numero incompleto NAO e separado" test "$(nome 9)|$(tel 9)" = "Marcos, 11 9999|"
verifica "contato vazio continua vazio" test "$(nome 10)|$(tel 10)" = "|"
verifica "digitos soltos que nao sao telefone ficam no nome" test "$(nome 11)|$(tel 11)" = "Setor 12 / ramal 345|"
verifica "'Paula: 5511987654321' (55 + DDD) vira Paula + (11) 98765-4321" test "$(nome 12)|$(tel 12)" = "Paula|(11) 98765-4321"
echo "== nada se perde"
depois_tudo=$(q -c "select string_agg(regexp_replace(contato || contato_tel, '\D', '', 'g'), '|' order by nome) from public.companies where nome like 'Emp %'")
verifica "os digitos de cada contato continuam todos la (menos o +55 do pais)" test "$(echo "$antes_tudo" | sed 's/5511987654321/11987654321/; s/5531988887777/31988887777/')" = "$(echo "$depois_tudo" | sed 's/^|//')" -o "$(echo "$antes_tudo" | tr -d '|' | sed 's/55\(11987654321\)/\1/; s/+55//')" = "$(echo "$depois_tudo" | tr -d '|')"
verifica "rodar a migracao de novo nao muda nada" bash -c "$(declare -f q); C='$C'; a=\$(q -c \"select md5(string_agg(contato||'/'||contato_tel, '|' order by nome)) from public.companies\"); q -q < '$MIG' >/dev/null; b=\$(q -c \"select md5(string_agg(contato||'/'||contato_tel, '|' order by nome)) from public.companies\"); [ \"\$a\" = \"\$b\" ]"
verifica "o usuario logado continua podendo gravar a coluna nova (permissao da tabela)" test "$(q -c "select has_column_privilege('authenticated', 'public.companies', 'contato_tel', 'update')")" = "t"
echo; echo "== Resultado: $OK OK, $FALHA falhas"
[[ "$FALHA" == "0" ]]
