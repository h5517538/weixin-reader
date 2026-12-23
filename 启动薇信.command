#!/bin/zsh
cd "${0:A:h}"
exec cargo run --release --locked
