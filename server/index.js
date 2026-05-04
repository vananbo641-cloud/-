require('dotenv').config();
const express = require('express');
const multer = require('multer');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const MISTRAL_KEY = process.env.MISTRAL_API_KEY;
const DEEPSEEK_KEY = process.env.DEEPSEEK_API_KEY;

if (!MISTRAL_KEY) { console.error('❌ 缺少 MISTRAL_API_KEY'); process.exit(1); }
if (!DEEPSEEK_KEY) { console.error('❌ 缺少 DEEPSEEK_API_KEY'); process.exit(1); }

app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(express.static(path.join(__dirname, '../public')));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('只支持图片文件'));
  }
});

// 图片识别 — Mistral Vision
async function callMistralVision(base64, mimeType, prompt) {
  const res = await fetch('https://api.mistral.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${MISTRAL_KEY}`
    },
    body: JSON.stringify({
      model: 'pixtral-12b-2409',
      max_tokens: 1000,
      messages: [{
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64}` } },
          { type: 'text', text: prompt }
        ]
      }]
    })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Mistral API 错误 ${res.status}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

// 文字处理 — DeepSeek
async function callDeepSeek(messages, maxTokens = 1000) {
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${DEEPSEEK_KEY}`
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      max_tokens: maxTokens,
      messages
    })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `DeepSeek API 错误 ${res.status}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

// 路由：图片识别 → 生成笔记（Mistral）
app.post('/api/analyze', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: '请上传图片' });
    const base64 = req.file.buffer.toString('base64');
    const mimeType = req.file.mimetype;
    const prompt = '请仔细分析这张图片，以结构化笔记整理所有内容。用中文回复，严格按此格式：\n标题：（不超过10字）\n摘要：（2-3句话概括）\n要点：\n- （要点1）\n- （要点2）\n- （更多要点...）\n标签：（单个词，如：会议/学习/生活/工作/美食/旅行）';
    const text = await callMistralVision(base64, mimeType, prompt);
    const titleMatch = text.match(/标题[：:]\s*(.+)/);
    const tagMatch = text.match(/标签[：:]\s*(.+)/);
    res.json({
      content: text,
      title: titleMatch ? titleMatch[1].trim() : '拍照笔记',
      tag: tagMatch ? tagMatch[1].trim() : '笔记'
    });
  } catch (err) {
    console.error('analyze error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// 路由：翻译（DeepSeek）
app.post('/api/translate', async (req, res) => {
  try {
    const { content, targetLang = 'English' } = req.body;
    if (!content) return res.status(400).json({ error: '缺少内容' });
    const text = await callDeepSeek([{
      role: 'user',
      content: `将以下笔记翻译成${targetLang}，保持原有结构和格式：\n\n${content}`
    }]);
    res.json({ translation: text });
  } catch (err) {
    console.error('translate error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// 路由：提问（DeepSeek）
app.post('/api/ask', async (req, res) => {
  try {
    const { content, question } = req.body;
    if (!content || !question) return res.status(400).json({ error: '缺少参数' });
    const text = await callDeepSeek([{
      role: 'user',
      content: `以下是一篇笔记内容：\n\n${content}\n\n用户问题：${question}\n\n请根据笔记内容简洁回答，如笔记中无相关内容可结合通识知识作答。`
    }], 800);
    res.json({ answer: text });
  } catch (err) {
    console.error('ask error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// 健康检查
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'BauBo Note 运行中（Mistral 识图 + DeepSeek 问答）' });
});

app.listen(PORT, () => {
  console.log(`\n✅ BauBo Note 启动成功`);
  console.log(`   图片识别：Mistral pixtral-12b`);
  console.log(`   翻译问答：DeepSeek`);
  console.log(`   本地访问：http://localhost:${PORT}`);
  console.log(`   按 Ctrl+C 停止\n`);
});
