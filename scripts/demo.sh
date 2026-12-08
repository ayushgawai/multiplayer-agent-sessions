#!/usr/bin/env bash
# One-command demo: model serving (M1), session service, CRDT server, web client, seeded session.
#
#   scripts/demo.sh            # install what is missing, start everything, open http://localhost:5173
#   SKIP_INSTALL=1 scripts/demo.sh
#
# m1-b (ModernBERT) runs live only if its checkpoint is present at
# checkpoints/m1-b/seed-13/step-*/ (model.safetensors, config.json, tokenizer files) and torch is
# installed. Without it, live catch-ups use m1-a (BM25); the explorer and results pages still show
# every model, because they read the committed evaluation outputs.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VENV="${DEMO_VENV:-$ROOT/.venv-demo}"
LOGS="$ROOT/tmp/demo-logs"
mkdir -p "$LOGS"

PY_BIN="${PYTHON:-}"
if [ -z "$PY_BIN" ]; then
  for candidate in python3.12 python3.13 python3.11 python3.10 python3; do
    if command -v "$candidate" >/dev/null && "$candidate" -c 'import sys; sys.exit(sys.version_info < (3, 10))'; then
      PY_BIN="$(command -v "$candidate")"
      break
    fi
  done
fi
[ -n "$PY_BIN" ] || { echo "Need Python 3.10+ (set PYTHON=/path/to/python3.12)"; exit 1; }

HAS_CKPT=0
ls "$ROOT"/checkpoints/m1-b/seed-13/step-*/model.safetensors >/dev/null 2>&1 && HAS_CKPT=1

if [ "${SKIP_INSTALL:-0}" != "1" ]; then
  [ -x "$VENV/bin/python" ] || "$PY_BIN" -m venv "$VENV"
  "$VENV/bin/pip" install -q -r "$ROOT/requirements.txt"
  if [ "$HAS_CKPT" = "1" ] && ! "$VENV/bin/python" -c "import torch, transformers" 2>/dev/null; then
    "$VENV/bin/pip" install -q "torch>=2.11" "transformers>=5.22.1"
  fi
  (cd "$ROOT/client" && [ -d node_modules ] || npm ci --no-audit --no-fund)
  (cd "$ROOT/crdt-server" && [ -d node_modules ] || npm ci --no-audit --no-fund)
fi

CANDIDATE=m1-a
if [ "$HAS_CKPT" = "1" ] && "$VENV/bin/python" -c "import torch, transformers" 2>/dev/null; then
  CANDIDATE=m1-b
fi

PIDS=()
cleanup() { echo; echo "Stopping demo..."; kill "${PIDS[@]}" 2>/dev/null || true; }
trap cleanup EXIT INT TERM

wait_for() { for _ in $(seq 1 90); do curl -sf "$1" >/dev/null && return 0; sleep 1; done; echo "Timed out waiting for $1 (see $LOGS)"; exit 1; }

echo "Starting model serving on :8001 (live M1 candidate: $CANDIDATE)"
(cd "$ROOT/serving" && M1_CANDIDATE=$CANDIDATE exec "$VENV/bin/python" -m uvicorn serve:app --port 8001) >"$LOGS/serving.log" 2>&1 &
PIDS+=($!)
echo "Starting session service on :8000"
# A file database, not the in-memory default: in-memory SQLite shares one connection across
# threads, and the client's stream + event fetch on join can crash it.
rm -f "$ROOT/tmp/demo-session.db"
(cd "$ROOT/session-service" && DATABASE_URL="sqlite+pysqlite:///$ROOT/tmp/demo-session.db" M1_SERVING_URL=http://localhost:8001 M1_CANDIDATE=$CANDIDATE exec "$VENV/bin/python" -m uvicorn app.main:app --port 8000) >"$LOGS/session.log" 2>&1 &
PIDS+=($!)
echo "Starting CRDT server on :1234"
(cd "$ROOT/crdt-server" && exec npx tsx src/main.ts) >"$LOGS/crdt.log" 2>&1 &
PIDS+=($!)
echo "Starting web client on :5173"
(cd "$ROOT/client" && exec npx vite --port 5173 --strictPort) >"$LOGS/client.log" 2>&1 &
PIDS+=($!)

wait_for http://localhost:8001/healthz
wait_for http://localhost:8000/healthz
wait_for http://localhost:5173
# Warm up the live model so the first click is fast.
curl -sf -X POST http://localhost:8001/v1/models/m1/predict -H 'content-type: application/json' \
  -d "{\"inputs\":{\"context_spans\":[\"warm up\"]},\"params\":{\"candidate\":\"$CANDIDATE\"}}" >/dev/null || true

SEED="$("$VENV/bin/python" "$ROOT/scripts/seed_demo_session.py")"
SID="$(echo "$SEED" | "$VENV/bin/python" -c 'import json,sys; print(json.load(sys.stdin)["session_id"])')"
CODE="$(echo "$SEED" | "$VENV/bin/python" -c 'import json,sys; print(json.load(sys.stdin)["join_code"])')"
echo "$SEED" >"$ROOT/client/public/demo-session.json"  # the lobby prefills from this

# Build the DuckDB warehouse from the new session plus the pinned datasets (the Data pipeline tab).
echo "Building the warehouse (logs: $LOGS/warehouse.log)"
if [ ! -f "$ROOT/data/mast/hf/MAD_full_dataset.json" ]; then
  # MAST is gitignored: fetch the pinned public release once (about 200 MB, no token), keep STATS.md as committed.
  echo "  first run: downloading the MAST dataset"
  "$VENV/bin/python" "$ROOT/data/scripts/download_mast.py" >>"$LOGS/warehouse.log" 2>&1 \
    && git -C "$ROOT" checkout -- data/mast/STATS.md 2>/dev/null || echo "  MAST download failed; see $LOGS/warehouse.log"
fi
{ "$VENV/bin/python" "$ROOT/scripts/export_session_events.py" && (cd "$ROOT" && "$VENV/bin/python" infra/warehouse/pipeline.py); } \
  >"$LOGS/warehouse.log" 2>&1 || echo "  warehouse build failed; see $LOGS/warehouse.log (the other tabs still work)"

cat <<EOF

Demo is running.  Open http://localhost:5173

  Team workspace         http://localhost:5173/#workspace
  Live session           http://localhost:5173/#session
      join as Pramod:         session id  $SID
                              join code   $CODE
  Results                http://localhost:5173/#results
  Data pipeline          http://localhost:5173/#pipeline
  Explorer               http://localhost:5173/#explorer
  Playground             http://localhost:5173/#tryit

Live catch-up model: $CANDIDATE.  Logs: $LOGS.  Press Ctrl-C to stop.
EOF
[ "${NO_OPEN:-0}" = "1" ] || { command -v open >/dev/null && open "http://localhost:5173/#workspace"; } || true
wait
