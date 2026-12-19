#!/bin/bash
# iStore 前端磁盘显示名补丁。幂等。
# 前提：istore-ui 已被 luci-app-store/prepare 解压到 build_dir。
# 把磁盘选项显示从 mount 改为优先 display 字段（后端 store.lua 提供），
# 让系统盘(/)与 114G 数据盘(/mmt/sd1)在应用商店列表里名字不冲突；安装路径不变。
set -e
ROOT="$(pwd)"

INDEX_FILES=$(find "$ROOT/build_dir" -path "*istore-ui-*/app-store-ui/src/dist/luci-static/istore/index.js" 2>/dev/null || true)
if [ -z "$INDEX_FILES" ]; then
  echo "[istore-ui patch] index.js 未找到，跳过（可能 prepare 未触发解压）"
  exit 0
fi

OLD='_(S.mount)+" \\u3010"+_(S.size)+"\\u3011"'
NEW='_(S.display||S.mount)+" \\u3010"+_(S.size)+"\\u3011"'

for f in $INDEX_FILES; do
  python3 - "$f" "$OLD" "$NEW" <<'PY'
import sys
path, old, new = sys.argv[1], sys.argv[2], sys.argv[3]
s = open(path, encoding="utf-8", errors="replace").read()
if new in s:
    print("[istore-ui patch] already applied:", path); sys.exit(0)
n = s.count(old)
if n == 0:
    print("[istore-ui patch] WARN pattern not found (upstream changed):", path); sys.exit(0)
open(path, "w", encoding="utf-8").write(s.replace(old, new, 1))
print("[istore-ui patch] patched:", path)
PY
done
