#!/bin/sh
# Starts the voice server on this computer only, then says and hears one short sentence so the models are loaded
# before you first press the microphone. Tyroflow's start does this for you.
cd "$(dirname "$0")" || exit 1
HERE="$(pwd)"
[ -x .venv/bin/python ] || { echo "Voice is not set up yet. Run voice/setup-voice.sh first."; exit 1; }
PORT="${VOICE_PORT:-4318}"
export HF_HOME="$HERE/models" XDG_CACHE_HOME="$HERE/.cache" PYTHONUNBUFFERED=1
if curl -s -m 2 "http://127.0.0.1:$PORT/v1/models" >/dev/null 2>&1; then echo "Voice is already running."; exit 0; fi
nohup .venv/bin/python -m mlx_audio.server --host 127.0.0.1 --port "$PORT" --log-dir "$HERE/logs" > "$HERE/voice.log" 2>&1 &
(
  i=0; until curl -s -m 2 "http://127.0.0.1:$PORT/v1/models" >/dev/null 2>&1; do i=$((i+1)); [ "$i" -gt 600 ] && exit 0; sleep 2; done
  read_json() { .venv/bin/python -c "import json,sys;j=json.load(open('voice.json'));print($1)" 2>/dev/null; }
  SAY="${VOICE_SAY_MODEL:-$(read_json "j['engines'][0]['sayModel']")}"; WHO="${VOICE_NAME:-$(read_json "j['engines'][0]['voice']")}"; HEAR="${VOICE_HEAR_MODEL:-$(read_json "j['hearModel']")}"
  curl -s -m 1800 -o "$HERE/.warm.wav" "http://127.0.0.1:$PORT/v1/audio/speech" -H 'content-type: application/json' -d "{\"model\":\"$SAY\",\"input\":\"Ready when you are.\",\"voice\":\"$WHO\",\"response_format\":\"wav\"}" >/dev/null 2>&1
  [ -s "$HERE/.warm.wav" ] && curl -s -m 1800 "http://127.0.0.1:$PORT/v1/audio/transcriptions" -F "file=@$HERE/.warm.wav" -F "model=$HEAR" -F "response_format=json" > "$HERE/.warm.txt" 2>&1
) >/dev/null 2>&1 &
echo "Voice is starting on http://127.0.0.1:$PORT"
