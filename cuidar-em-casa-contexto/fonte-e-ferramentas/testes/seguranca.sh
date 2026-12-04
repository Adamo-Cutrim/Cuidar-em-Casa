#!/usr/bin/env bash
# Teste automatico de seguranca (tarefa S1). O trabalho esta em seguranca.py; leia o comeco dele.
#
# Modo sem contas (padrao, qualquer pessoa pode rodar; nao cria nada no banco):
#   bash cuidar-em-casa-contexto/fonte-e-ferramentas/testes/seguranca.sh
#   -> cabecalhos da producao, banco sem login (T4) e politica de senha do servidor (S3).
#
# Modo com contas descartaveis (so o dono do projeto, no proprio terminal; tarefa V9 do TAREFAS_PENDENTES.md):
#   read -rs CUIDAR_CHAVE_SECRETA && export CUIDAR_CHAVE_SECRETA \
#     && bash cuidar-em-casa-contexto/fonte-e-ferramentas/testes/seguranca.sh; unset CUIDAR_CHAVE_SECRETA
#   (o read -s le a chave sem mostrar nem guardar no historico; cole a chave e tecle Enter)
#   -> alem do modo sem contas: duas contas descartaveis, isolamento (T5), metadados de admin (T7), validade do token (S5),
#      contas apagadas no fim e contagem final igual a inicial.
#
# A chave NUNCA vai em argumento de comando, em arquivo ou no repositorio (que e publico).
set +x
set -u
AQUI="$(cd "$(dirname "$0")" && pwd)"
PY=""
for c in python3 python; do   # no Windows o "python3" pode ser so o atalho da loja, que nao roda nada
  command -v "$c" >/dev/null 2>&1 && "$c" -c "import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)" >/dev/null 2>&1 && { PY="$c"; break; }
done
[ -n "$PY" ] || { echo "Precisa de Python 3.8 ou mais novo."; exit 2; }
exec "$PY" -I "$AQUI/seguranca.py"
