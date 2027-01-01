#!/usr/bin/env bash
set -euo pipefail
mkdir -p dist
rustc --target wasm32-unknown-unknown --crate-type cdylib -C opt-level=z -C panic=abort -C lto=yes src/lib.rs -o dist/anatomy_core.wasm
python3 - << 'PY'
import base64
wasm_b64 = base64.b64encode(open("dist/anatomy_core.wasm", "rb").read()).decode("ascii")
tpl = open("web/template.html", "r", encoding="utf-8").read()
out = tpl.replace("__WASM_BASE64__", wasm_b64)
open("dist/index.html", "w", encoding="utf-8").write(out)
print("Built dist/index.html:", len(out), "bytes")
PY
