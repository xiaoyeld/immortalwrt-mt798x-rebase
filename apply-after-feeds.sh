#!/bin/bash
# 阶段二：在 ./scripts/feeds install -a 之后、make defconfig 之前运行。
# 覆盖 feeds 里的 LuCI/iStore 定制源码（feeds update 会把它们刷回官方版）。
set -e
ROOT="$(pwd)"
KIT="$(cd "$(dirname "$0")" && pwd)"

echo "==> [after-feeds] ROOT=$ROOT KIT=$KIT"

# 两个较大的上游文件用 gzip+base64 存放，先在补丁镜像里还原
mkdir -p "$KIT/patches/feeds/istore/luci/luci-app-store/luasrc/controller"
base64 -d "$KIT/patches/_encoded/store.lua.gz.b64" | gunzip -c \
  > "$KIT/patches/feeds/istore/luci/luci-app-store/luasrc/controller/store.lua"
mkdir -p "$KIT/patches/feeds/luci/applications/luci-app-dockerman/htdocs/luci-static/resources/dockerman"
base64 -d "$KIT/patches/_encoded/common.js.gz.b64" | gunzip -c \
  > "$KIT/patches/feeds/luci/applications/luci-app-dockerman/htdocs/luci-static/resources/dockerman/common.js"

# 整目录镜像覆盖 feeds 下所有定制文件
cp -rf "$KIT/patches/feeds/." "$ROOT/feeds/"

echo "==> [after-feeds] done"
