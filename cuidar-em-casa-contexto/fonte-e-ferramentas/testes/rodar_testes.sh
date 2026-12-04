#!/usr/bin/env bash
# Roda os testes de navegador do site contra o Supabase simulado.
# Uso: fonte-e-ferramentas/testes/rodar_testes.sh   (precisa de Python 3 e playwright)
# Funciona no Linux, no macOS e no Windows (Git Bash).
# Sessoes que rodam testes AO MESMO TEMPO usam portas diferentes: CUIDAR_PORTA_BASE=9100 ./rodar_testes.sh
#   (site = BASE, Supabase simulado = BASE+1, ViaCEP simulado = BASE+2; padrao 8765). Cada execucao tem a propria pasta de resultados.
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
# No Windows (Git Bash) o Python precisa de caminhos no formato C:/...
AQUI_PY="$(cd "$AQUI" && (pwd -W 2>/dev/null || pwd))"
# No Windows o comando python3 costuma ser um atalho da Microsoft Store que não roda; testa de verdade.
PY=python3; python3 -c '' 2>/dev/null || PY=python
export PYTHONIOENCODING=utf-8 PYTHONUTF8=1
# Testes unitarios (Node): modulos de site/src, sem navegador. Rapidos, por isso vao primeiro.
if command -v node >/dev/null 2>&1; then
  node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test "$AQUI_PY/unit/"
else
  echo "(node nao encontrado: testes unitarios pulados)"
fi
TMP_ABS="${TMPDIR:-${TEMP:-/tmp}}"
PORTA="${CUIDAR_PORTA_BASE:-8765}"; export CUIDAR_PORTA_BASE="$PORTA"
SHOT_DIR="${SHOT_DIR:-$(mktemp -d "$TMP_ABS/cuidar-testes.XXXXXX")/}"   # pasta propria da execucao: duas execucoes nao leem o resultado uma da outra
export SITE_DIR="$AQUI_PY/site_test" SHOT_DIR
rm -rf "$AQUI/site_test"; cp -r "$AQUI/../../site" "$AQUI/site_test"
# O site de teste fala com o mock local em vez do Supabase real: troca o endereco em TODOS os arquivos
# (desde a v17 parte 4 ele mora em src/app/state.js, nao no app.js). Se sobrar algum, para aqui.
REAL="ynbqblvdtgwabczbssfp.supabase.co"
grep -rl "$REAL" "$AQUI/site_test" | while read -r f; do sed -i "s#https://$REAL#http://127.0.0.1:$((PORTA+1))#g" "$f"; done
REAL_CEP="viacep.com.br"
grep -rl "$REAL_CEP" "$AQUI/site_test" | while read -r f; do sed -i "s#https://$REAL_CEP#http://127.0.0.1:$((PORTA+2))#g" "$f"; done
if grep -rq "$REAL_CEP" "$AQUI/site_test"; then echo "ERRO: o site de teste ainda aponta para o ViaCEP real:"; grep -rl "$REAL_CEP" "$AQUI/site_test"; exit 1; fi
if grep -rq "$REAL" "$AQUI/site_test"; then echo "ERRO: o site de teste ainda aponta para o Supabase real:"; grep -rl "$REAL" "$AQUI/site_test"; exit 1; fi
# CSP_ESTRITA=1: testa com style-src sem 'unsafe-inline' (como ficaria a producao depois da E3).
if [ -n "${CSP_ESTRITA:-}" ]; then
  sed -i "s/style-src 'self' 'unsafe-inline'/style-src 'self'/" "$AQUI/site_test/vercel.json"
  if grep -q "unsafe-inline" "$AQUI/site_test/vercel.json"; then echo "CSP estrita nao aplicada"; exit 1; fi
  echo "(CSP estrita ativa: sem unsafe-inline em style-src)"
fi
$PY "$AQUI/harness.py" mock & M=$!
$PY "$AQUI/harness.py" static & S=$!
trap 'kill $M $S 2>/dev/null; rm -rf "$AQUI/site_test"' EXIT
# Espera os tres servidores simulados responderem (antes esperava 1 segundo fixo, o que falhou 1 vez em 3 numa maquina ocupada).
for p in "$PORTA" "$((PORTA+1))" "$((PORTA+2))"; do
  pronto=0
  for _ in $(seq 1 60); do
    if $PY -c "import socket,sys; s=socket.socket(); s.settimeout(0.5); s.connect(('127.0.0.1', int(sys.argv[1])))" "$p" 2>/dev/null; then pronto=1; break; fi
    sleep 0.5
  done
  [ "$pronto" = "1" ] || { echo "ERRO: o servidor simulado da porta $p nao respondeu em 30 s (porta ocupada por outra execucao? use CUIDAR_PORTA_BASE=<outra base>)"; exit 1; }
done
$PY "$AQUI/t1.py"
$PY "$AQUI/t2.py" | tee "$SHOT_DIR/t2_saida.txt"
grep -q ' 0 falhas' "$SHOT_DIR/t2_saida.txt"
$PY "$AQUI/t4.py" | tee "$SHOT_DIR/t4_saida.txt"
grep -q ' 0 falhas' "$SHOT_DIR/t4_saida.txt"
$PY "$AQUI/t5.py" | tee "$SHOT_DIR/t5_saida.txt"
grep -q ' 0 falhas' "$SHOT_DIR/t5_saida.txt"
$PY "$AQUI/t6.py" | tee "$SHOT_DIR/t6_saida.txt"
grep -q ' 0 falhas' "$SHOT_DIR/t6_saida.txt"
$PY "$AQUI/t7.py" | tee "$SHOT_DIR/t7_saida.txt"
grep -q ' 0 falhas' "$SHOT_DIR/t7_saida.txt"
$PY "$AQUI/t8.py" | tee "$SHOT_DIR/t8_saida.txt"
grep -q ' 0 falhas' "$SHOT_DIR/t8_saida.txt"
$PY "$AQUI/t10.py" | tee "$SHOT_DIR/t10_saida.txt"
grep -q ' 0 falhas' "$SHOT_DIR/t10_saida.txt"
$PY "$AQUI/t11.py" | tee "$SHOT_DIR/t11_saida.txt"
grep -q ' 0 falhas' "$SHOT_DIR/t11_saida.txt"
$PY "$AQUI/t12.py" | tee "$SHOT_DIR/t12_saida.txt"
grep -q ' 0 falhas' "$SHOT_DIR/t12_saida.txt"
$PY "$AQUI/t13.py" | tee "$SHOT_DIR/t13_saida.txt"
grep -q ' 0 falhas' "$SHOT_DIR/t13_saida.txt"
