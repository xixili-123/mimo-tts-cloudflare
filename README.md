# MiMo TTS → Cloudflare Worker → 栖阅

这是一个不需要本地电脑常驻运行的 MiMo TTS 中转 Worker。

## 架构

栖阅 → Cloudflare Worker `/tts` → Xiaomi MiMo API → WAV → 栖阅

## 1. Cloudflare

创建 Worker 后，把 `worker.js` 的内容放入 Worker 编辑器并部署。

然后在 Worker 的 Settings → Variables and Secrets 中添加：

- Name: `MIMO_API_KEY`
- Type: Secret
- Value: 你的 MiMo API Key

不要把 API Key 上传到 GitHub。

可选：

- `MIMO_MODEL` = `mimo-v2.5-tts`
- `MIMO_VOICE` = `冰糖`

如果希望只有栖阅能调用，再添加 Secret：

- `TTS_CLIENT_TOKEN` = 你自己设置的一串随机字符串

## 2. 测试

部署后访问：

`https://你的-worker.workers.dev/health`

应返回 JSON，包含 `"ok": true`。

TTS：

POST `https://你的-worker.workers.dev/tts`

JSON：

{
  "text": "你好，这是 MiMo TTS 测试。",
  "voice": "冰糖",
  "style": "自然、清晰、适合中文有声小说朗读，语速适中。"
}

接口成功后直接返回 `audio/wav`。

## 3. MiMo 官方接口

当前 MiMo 官方文档的 TTS 模型为 `mimo-v2.5-tts`，
官方 OpenAI-compatible Base URL 为：

https://api.xiaomimimo.com/v1

官方 TTS 非流式调用使用：
POST /v1/chat/completions

文本放在 assistant message，声音通过 audio.voice 指定。

## 4. 安全

MiMo API Key 只放 Cloudflare Secret。
不要提交到 GitHub。
如果 API Key 已经发到聊天、截图、GitHub 或其他公开位置，请立即重新生成。
Cloudflare deployment
TTS configuration update
