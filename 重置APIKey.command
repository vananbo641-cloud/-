#!/bin/bash
DIR="$(cd "$(dirname "$0")" && pwd)"

osascript -e 'display dialog "确定要重置 API Key 吗？\n重置后下次启动需要重新填写。" with title "BauBo Note" buttons {"取消", "确定重置"} default button "取消"' -e 'button returned of result' | grep -q "确定重置"

if [ $? -eq 0 ]; then
  rm -f "$DIR/.env"
  osascript -e 'display notification "API Key 已重置，请重新启动应用" with title "BauBo Note"'
fi
