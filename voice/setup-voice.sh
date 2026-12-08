#!/bin/sh
# Sets up the voice server that Tyroflow can talk and listen through. For a Mac with an Apple chip (M1 or newer).
# Everything it downloads stays inside this folder: the Python packages, the models, and the caches.
# It needs "uv" (https://docs.astral.sh/uv/). Run it once; start Tyroflow afterwards and the voice starts with it.
set -e
cd "$(dirname "$0")"
HERE="$(pwd)"
export UV_CACHE_DIR="$HERE/.cache/uv" UV_PYTHON_INSTALL_DIR="$HERE/.python" HF_HOME="$HERE/models" XDG_CACHE_HOME="$HERE/.cache"
if [ "$(uname -s)" != "Darwin" ] || [ "$(uname -m)" != "arm64" ]; then
  echo "This voice server needs a Mac with an Apple chip. On other computers, point Tyroflow at any speech server"
  echo "that speaks the common format: see \"Voice\" in docs/manual.md."
  exit 1
fi
command -v uv >/dev/null 2>&1 || { echo "This needs uv. Install it from https://docs.astral.sh/uv/ and run this again."; exit 1; }
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python "mlx-audio[all]" "misaki[en]"
# The speech models here do not use PyTorch, and it is a large download that slows every start. Leave it out.
uv pip uninstall --python .venv/bin/python torch curated-transformers spacy-curated-transformers 2>/dev/null || true
uv pip install --python .venv/bin/python "en_core_web_sm @ https://github.com/explosion/spacy-models/releases/download/en_core_web_sm-3.8.0/en_core_web_sm-3.8.0-py3-none-any.whl"
.venv/bin/python -m compileall -q .venv/lib >/dev/null 2>&1 || true
echo "Voice is set up. Start Tyroflow and it starts too. The first start downloads the models (about 3 GB) and can take several minutes."
