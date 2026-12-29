#!/bin/sh
# Needs Rust with: rustup target add wasm32-unknown-unknown
set -e
cd "$(dirname "$0")"
target="${CARGO_TARGET_DIR:-target}"
cargo build --release --target wasm32-unknown-unknown
cp "$target/wasm32-unknown-unknown/release/kit_painter_engine.wasm" ../src/brushes/engine.wasm
ls -l ../src/brushes/engine.wasm
