#!/bin/bash
# 阶段一：在 ./scripts/feeds update -a 之前运行。
# 覆盖 feeds.conf.default（加入 nikki/daeuniverse/istore 源）、version、DTS、defconfig。
set -e
ROOT="$(pwd)"
KIT="$(cd "$(dirname "$0")" && pwd)"

echo "==> [before-feeds] ROOT=$ROOT KIT=$KIT"

cp -f "$KIT/patches/feeds.conf.default" "$ROOT/feeds.conf.default"
cp -f "$KIT/patches/version"             "$ROOT/version"
cp -f "$KIT/patches/defconfig/mt7981-sl3000.config" "$ROOT/defconfig/mt7981-sl3000.config"
cp -f "$KIT/patches/target/linux/mediatek/dts-ext/mt7981b-sl-3000-emmc.dts" \
      "$ROOT/target/linux/mediatek/dts-ext/mt7981b-sl-3000-emmc.dts"

# 启用 honk + LuCI：幂等注入，避免改动 600 行的 defconfig 源文件本体。
# honk 源码由 prepare-honk.sh 在 feeds 之后 clone；vmlinux-btf-builtin 已通过
# PROVIDES:=@vmlinux-btf 顶替 honk 依赖的 vmlinux-btf，不会拉回编译失败的包。
CFG="$ROOT/defconfig/mt7981-sl3000.config"
if ! grep -q '^CONFIG_PACKAGE_honk=y' "$CFG"; then
  sed -i '/^CONFIG_PACKAGE_vmlinux-btf-builtin=y/i\
# 源码由 prepare-honk.sh 在编译期 clone 到 feeds/daeuniverse/honk/src\
CONFIG_PACKAGE_honk=y\
CONFIG_PACKAGE_luci-app-honk=y' "$CFG"
fi

echo "==> [before-feeds] done"
