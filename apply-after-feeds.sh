#!/bin/bash
# 阶段二：在 ./scripts/feeds install -a 之后、make defconfig 之前运行。
# 覆盖 feeds 里的 LuCI/iStore 定制源码（feeds update 会把它们刷回官方版）。
set -e
ROOT="$(pwd)"
KIT="$(cd "$(dirname "$0")" && pwd)"

echo "==> [after-feeds] ROOT=$ROOT KIT=$KIT"

# 整目录镜像覆盖 feeds 下所有定制文件
cp -rf "$KIT/patches/feeds/." "$ROOT/feeds/"

echo "==> [after-feeds] done"
