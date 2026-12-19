#!/bin/bash
# 准备 honk (eBPF 透明代理) 的源码与 Rust 工具链。
# 必须在 ./scripts/feeds update -a && install -a 之后、make 之前运行。
# daeuniverse 的 honk OpenWrt 包只包含 Makefile/脚本，源码不提交进 feed，
# 需要单独 clone 到 feeds/daeuniverse/honk/src，否则 Build/Prepare 直接 exit 1。
set -euo pipefail

ROOT="$(pwd)"
HONK_PKG="$ROOT/feeds/daeuniverse/honk"
HONK_SRC="$HONK_PKG/src"
HONK_TAG="v0.1.0-beta.7"

echo "==> [honk] ROOT=$ROOT"

# 1) clone honk 源码到包目录的 src/（浅克隆指定 tag）
if [ ! -d "$HONK_SRC/.git" ]; then
  rm -rf "$HONK_SRC"
  echo "==> [honk] cloning $HONK_TAG -> $HONK_SRC"
  git clone --depth 1 --branch "$HONK_TAG" https://github.com/daeuniverse/honk.git "$HONK_SRC"
else
  echo "==> [honk] src already present, skip clone"
fi

# 2) 从源码读取 pin 的工具链版本（与源码保持一致）
STABLE_VER="$(grep -oP '^channel\s*=\s*"\K[^"]+' "$HONK_SRC/rust-toolchain.toml")"
EBPF_VER="$(grep -oP '^channel\s*=\s*"\K[^"]+' "$HONK_SRC/crates/honk-ebpf/rust-toolchain.toml")"
# shellcheck disable=SC1091
. "$HONK_SRC/.github/ci/pins.env"
echo "==> [honk] rust stable=$STABLE_VER  ebpf=$EBPF_VER  bpf-linker=$BPF_LINKER_VERSION"

# 3) 安装 rustup（若尚无）
if ! command -v rustup >/dev/null 2>&1; then
  echo "==> [honk] installing rustup"
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain none
fi
# shellcheck disable=SC1091
. "$HOME/.cargo/env"
export PATH="$HOME/.cargo/bin:$PATH"

# 4) 安装 stable（含 aarch64 musl target，用于交叉编译 honk-core）
rustup toolchain install "$STABLE_VER" --profile minimal --target aarch64-unknown-linux-musl
# 5) 安装 nightly（含 rust-src + llvm-tools，用于编译 eBPF 对象）
rustup toolchain install "$EBPF_VER" --profile minimal --component rust-src --component llvm-tools
rustup default "$STABLE_VER"

# 6) 安装预编译 bpf-linker（校验 SHA256）
if ! command -v bpf-linker >/dev/null 2>&1; then
  echo "==> [honk] installing bpf-linker $BPF_LINKER_VERSION"
  curl -fsSL --retry 3 -o "${RUNNER_TEMP:-/tmp}/bpf-linker.tar.zst" \
    "https://github.com/aya-rs/bpf-linker/releases/download/v${BPF_LINKER_VERSION}/bpf-linker-x86_64-unknown-linux-musl.tar.zst"
  echo "${BPF_LINKER_SHA256}  ${RUNNER_TEMP:-/tmp}/bpf-linker.tar.zst" | sha256sum -c -
  zstd -dc "${RUNNER_TEMP:-/tmp}/bpf-linker.tar.zst" | tar -xf - -C "$HOME/.cargo/bin"
fi
bpf-linker --version

echo "==> [honk] ready"
