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

echo "==> [before-feeds] done"
