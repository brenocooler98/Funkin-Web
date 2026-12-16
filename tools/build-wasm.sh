#!/bin/sh
set -e
cd "$(dirname "$0")/../rust"
cargo build --release --target wasm32-unknown-unknown
OUTPUT=target/wasm32-unknown-unknown/release/funkin_web.wasm
mkdir -p ../wasm
if command -v wasm-opt > /dev/null; then
  wasm-opt -O3 --enable-bulk-memory --enable-sign-ext --enable-mutable-globals --enable-nontrapping-float-to-int "$OUTPUT" -o ../wasm/engine.wasm
else
  cp "$OUTPUT" ../wasm/engine.wasm
fi
