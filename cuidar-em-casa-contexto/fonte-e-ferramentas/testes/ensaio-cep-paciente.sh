#!/usr/bin/env bash
# Ensaio da migracao 2026-12-02_cep_paciente.sql num PostgreSQL 17 descartavel (Docker), com as migracoes reais do projeto.
# Nao toca no Supabase. Confere: a coluna nova existe com padrao vazio (o app antigo continua funcionando); so aceita vazio ou
# 00000-000; quem ja existia fica com CEP vazio; o usuario logado consegue gravar a coluna.
# Uso: fonte-e-ferramentas/testes/ensaio-cep-paciente.sh   (precisa do Docker)
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"; SQL="$AQUI/../../backend/sql"
C="ensaio-cep-$$"; OK=0; FALHA=0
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
for f in "$SQL"/2026-11-17/2026*.sql "$SQL/2026-11-18_migracoes_aplicadas.sql" "$SQL/2026-11-18_remove_site_stage.sql" "$SQL/2026-11-24_valor_snapshot.sql" "$SQL/2026-11-24_tipo_ligado.sql" "$SQL/2026-11-24_permissoes_minimas_e_datas_protegidas.sql" "$SQL/2026-11-25_limite_de_registros_por_conta.sql" "$SQL/2026-11-25_excluir_minha_conta.sql" "$SQL/2026-11-30_contato_telefone_empresa.sql"; do
  q -q < "$f" >/dev/null || { echo "ERRO ao aplicar $(basename "$f")"; exit 1; }
done
U=aaaaaaaa-0000-4000-8000-00000000000a
q -q -c "insert into auth.users (id, email) values ('$U','ana@ensaio.test'); insert into public.patients (id, user_id, nome, endereco) values ('d0000000-0000-4000-8000-000000000001','$U','Paciente Antigo','Rua A, 10')"
MIG="$SQL/2026-12-02_cep_paciente.sql"
[[ -f "$MIG" ]] && q -q < "$MIG" >/dev/null || { echo "  FALHA  a migracao nao existe ou nao rodou: $MIG"; echo; echo "== Resultado: 0 OK, 1 falhas"; exit 1; }
tenta() { docker exec -i "$C" psql -U postgres -X -v ON_ERROR_STOP=1 -c "$1" >/dev/null 2>&1; }
falha() { ! "$@"; }
echo "== coluna"
verifica "a coluna cep existe, texto, nao nula, padrao vazio" test "$(q -c "select data_type||'|'||is_nullable||'|'||column_default from information_schema.columns where table_schema='public' and table_name='patients' and column_name='cep'")" = "text|NO|''::text"
verifica "paciente que ja existia fica com CEP vazio" test "$(q -c "select cep from public.patients where nome='Paciente Antigo'")" = ""
verifica "linha nova sem informar a coluna (app antigo) entra com CEP vazio" bash -c "$(declare -f q); C='$C'; q -c \"insert into public.patients (user_id, nome) values ('$U','Sem CEP'); select cep = '' from public.patients where nome='Sem CEP'\" | tail -1 | grep -q '^t\$'"
echo "== formato"
verifica "aceita 01001-000" tenta "insert into public.patients (user_id, nome, cep) values ('$U','Ok1','01001-000')"
verifica "aceita vazio" tenta "insert into public.patients (user_id, nome, cep) values ('$U','Ok2','')"
for ruim in '01001000' '1001-000' '01001-00' '01001-0000' 'abcde-fgh' ' 01001-000' '01001-000 '; do
  verifica "recusa '$ruim'" falha tenta "insert into public.patients (user_id, nome, cep) values ('$U','Ruim','$ruim')"
done
verifica "o usuario logado pode atualizar a coluna" test "$(q -c "select has_column_privilege('authenticated', 'public.patients', 'cep', 'update')")" = "t"
verifica "atualizar um paciente para um CEP valido funciona" tenta "update public.patients set cep = '74000-000' where nome = 'Paciente Antigo'"
verifica "e para um CEP invalido e recusado" falha tenta "update public.patients set cep = '123' where nome = 'Paciente Antigo'"
verifica "rodar a migracao de novo nao muda nada" bash -c "$(declare -f q); C='$C'; a=\$(q -c \"select md5(string_agg(nome||'/'||cep, '|' order by nome)) from public.patients\"); q -q < '$MIG' >/dev/null; b=\$(q -c \"select md5(string_agg(nome||'/'||cep, '|' order by nome)) from public.patients\"); [ \"\$a\" = \"\$b\" ]"
echo; echo "== Resultado: $OK OK, $FALHA falhas"
[[ "$FALHA" == "0" ]]
