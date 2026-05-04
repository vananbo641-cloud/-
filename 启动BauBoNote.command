#!/bin/bash

# BauBo Note 启动脚本
# 双击此文件即可启动应用

DIR="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE="$DIR/.env"
CONFIG_FILE="$DIR/config.txt"

# 检查配置文件
if [ ! -f "$ENV_FILE" ]; then
  # 首次运行，弹窗引导填写 API Key
  MISTRAL_KEY=$(osascript -e 'Tell application "System Events" to display dialog "【首次设置】请输入 Mistral API Key\n\n获取地址：https://console.mistral.ai" default answer "" with title "BauBo Note 配置" buttons {"确定"} default button "确定"' -e 'text returned of result')
  
  if [ -z "$MISTRAL_KEY" ]; then
    osascript -e 'display alert "Mistral API Key 不能为空，请重新启动并填写。" as warning'
    exit 1
  fi

  DEEPSEEK_KEY=$(osascript -e 'Tell application "System Events" to display dialog "请输入 DeepSeek API Key\n\n获取地址：https://platform.deepseek.com" default answer "" with title "BauBo Note 配置" buttons {"确定"} default button "确定"' -e 'text returned of result')

  if [ -z "$DEEPSEEK_KEY" ]; then
    osascript -e 'display alert "DeepSeek API Key 不能为空，请重新启动并填写。" as warning'
    exit 1
  fi

  # 写入 .env
  echo "MISTRAL_API_KEY=$MISTRAL_KEY" > "$ENV_FILE"
  echo "DEEPSEEK_API_KEY=$DEEPSEEK_KEY" >> "$ENV_FILE"
  echo "PORT=3000" >> "$ENV_FILE"

  osascript -e 'display notification "API Key 已保存，正在启动..." with title "BauBo Note"'
fi

# 安装依赖（如果还没装）
if [ ! -d "$DIR/node_modules" ]; then
  osascript -e 'display notification "首次运行，正在安装依赖（约30秒）..." with title "BauBo Note"'
  cd "$DIR" && /usr/local/bin/npm install 2>/dev/null || /opt/homebrew/bin/npm install 2>/dev/null
fi

# 启动服务
cd "$DIR"

# 找到 node 路径
NODE_BIN=$(which node 2>/dev/null || echo "/usr/local/bin/node")
if [ ! -f "$NODE_BIN" ]; then
  NODE_BIN="/opt/homebrew/bin/node"
fi

# 检查端口是否被占用，如果是则先杀掉
lsof -ti:3000 | xargs kill -9 2>/dev/null

# 启动服务器（后台运行）
"$NODE_BIN" server/index.js &
SERVER_PID=$!

# 等待服务启动
sleep 2

# 检查是否启动成功
if kill -0 $SERVER_PID 2>/dev/null; then
  # 打开浏览器
  open "http://localhost:3000"
  
  osascript -e 'display notification "BauBo Note 已启动！" with title "BauBo Note ✅"'
  
  # 显示运行中提示，点停止则关闭服务
  osascript -e 'display dialog "BauBo Note 正在运行中\nhttp://localhost:3000\n\n点击「停止服务」关闭应用" with title "BauBo Note" buttons {"重置API Key", "停止服务"} default button "停止服务"'
  
  CLICKED=$?
  
  # 如果点了重置 API Key
  if [ $? -eq 0 ]; then
    BUTTON=$(osascript -e 'display dialog "BauBo Note 正在运行中\nhttp://localhost:3000\n\n点击「停止服务」关闭应用" with title "BauBo Note" buttons {"重置API Key", "停止服务"} default button "停止服务"' -e 'button returned of result')
    if [ "$BUTTON" = "重置API Key" ]; then
      rm -f "$ENV_FILE"
      kill $SERVER_PID 2>/dev/null
      osascript -e 'display notification "API Key 已清除，请重新双击启动脚本" with title "BauBo Note"'
      exit 0
    fi
  fi
  
  # 停止服务
  kill $SERVER_PID 2>/dev/null
  lsof -ti:3000 | xargs kill -9 2>/dev/null
  osascript -e 'display notification "BauBo Note 已停止" with title "BauBo Note"'
else
  osascript -e 'display alert "启动失败，请检查 API Key 是否正确。\n\n删除 .env 文件后重新启动可重新配置。" as warning'
fi
