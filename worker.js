const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS
    }
  });
}

function getBearer(r) {
  const h = r.headers.get("Authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
}

function decodeBase64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function testPage() {
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>栖阅 MiMo TTS 测试</title>
<style>
body{
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  max-width:680px;
  margin:auto;
  padding:28px 18px;
  background:#f7f7f7;
  color:#222
}
.card{
  background:#fff;
  border-radius:16px;
  padding:22px;
  box-shadow:0 4px 20px #0001
}
textarea{
  width:100%;
  box-sizing:border-box;
  min-height:140px;
  border:1px solid #ddd;
  border-radius:10px;
  padding:12px;
  font-size:16px
}
select{
  width:100%;
  margin-top:12px;
  border:1px solid #ddd;
  border-radius:10px;
  padding:12px;
  font-size:16px;
  background:#fff
}
button{
  margin-top:14px;
  width:100%;
  border:0;
  border-radius:10px;
  padding:13px;
  font-size:16px;
  background:#222;
  color:#fff
}
button:disabled{
  opacity:.55
}
#status{
  margin-top:14px;
  padding:10px;
  border-radius:8px;
  background:#f1f1f1;
  white-space:pre-wrap
}
</style>
</head>
<body>
<div class="card">
<h1>🎧 栖阅 MiMo TTS 测试</h1>

<p>选择音色后测试 Worker → MiMo TTS → WAV。</p >

<textarea id="text">你好，这是栖阅 MiMo TTS 的测试声音。</textarea>

<select id="voice">
<option value="冰糖">冰糖｜中文女声</option>
<option value="茉莉">茉莉｜中文女声</option>
<option value="苏打">苏打｜中文男声</option>
<option value="白桦">白桦｜中文男声</option>
<option value="Mia">Mia｜英文女声</option>
<option value="Chloe">Chloe｜英文女声</option>
<option value="Milo">Milo｜英文男声</option>
<option value="Dean">Dean｜英文男声</option>
</select>

<button id="play">▶ 播放测试语音</button>

<div id="status">等待测试…</div>
</div>

<script>
const b=document.getElementById("play");
const t=document.getElementById("text");
const v=document.getElementById("voice");
const s=document.getElementById("status");

b.onclick=async()=>{
  b.disabled=true;
  s.textContent="正在合成，请稍候…";

  try{
    const r=await fetch("/tts",{
      method:"POST",
      headers:{
        "Content-Type":"application/json"
      },
      body:JSON.stringify({
        text:t.value,
        voice:v.value
      })
    });

    if(!r.ok){
      s.textContent="❌ "+await r.text();
      return;
    }

    const blob=await r.blob();

    s.textContent=
      "✅ 合成成功，正在播放（"+
      blob.size+
      " bytes）";

    const u=URL.createObjectURL(blob);
    const a=new Audio(u);

    a.onended=()=>{
      URL.revokeObjectURL(u);
    };

    await a.play();

  }catch(e){
    s.textContent=
      "❌ 请求失败："+(e?.message||e);
  }finally{
    b.disabled=false;
  }
};
</script>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      ...CORS,
      "Cache-Control": "no-store"
    }
  });
}

export default {
  async fetch(request, env) {

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: CORS
      });
    }

    const url = new URL(request.url);

    if (
      request.method === "GET" &&
      url.pathname === "/health"
    ) {
      return json({
        ok: true,
        service: "MiMo TTS Cloudflare Worker",
        model: env.MIMO_MODEL || "mimo-v2.5-tts",
        voice: env.MIMO_VOICE || "冰糖",
        voices: [
          "冰糖",
          "茉莉",
          "苏打",
          "白桦",
          "Mia",
          "Chloe",
          "Milo",
          "Dean"
        ]
      });
    }

    if (
      request.method === "GET" &&
      url.pathname === "/test"
    ) {
      return testPage();
    }

    if (
      request.method !== "POST" ||
      url.pathname !== "/tts"
    ) {
      return json({
        ok: true,
        message: "MiMo TTS proxy is running.",
        endpoints: {
          health: "GET /health",
          test: "GET /test",
          tts: "POST /tts"
        }
      });
    }

    if (!env.MIMO_API_KEY) {
      return json({
        ok: false,
        error: "Cloudflare Secret MIMO_API_KEY is not configured."
      }, 500);
    }

    try {

      const body = await request.json();

      const text = String(
        body.text ??
        body.content ??
        ""
      ).trim();

      if (!text) {
        return json({
          ok: false,
          error: "text is required"
        }, 400);
      }

      if (text.length > 12000) {
        return json({
          ok: false,
          error: "text is too long; maximum 12000 characters"
        }, 400);
      }

      if (env.TTS_CLIENT_TOKEN) {
        const supplied =
          getBearer(request) ||
          String(body.token || "");

        if (supplied !== env.TTS_CLIENT_TOKEN) {
          return json({
            ok: false,
            error: "Unauthorized"
          }, 401);
        }
      }

      const voice = String(
        body.voice ||
        env.MIMO_VOICE ||
        "冰糖"
      );

      const style = String(
        body.style ||
        "自然、清晰、连贯的中文有声小说朗读。语速适中，吐字清楚，人物对白有轻微情绪变化，不要播报腔。"
      );

      const upstream = await fetch(
        "https://api.xiaomimimo.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "api-key": env.MIMO_API_KEY,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model:
              env.MIMO_MODEL ||
              "mimo-v2.5-tts",

            messages: [
              {
                role: "user",
                content: style
              },
              {
                role: "assistant",
                content: text
              }
            ],

            audio: {
              format: "wav",
              voice: voice
            }
          })
        }
      );

      const raw = await upstream.text();

      if (!upstream.ok) {
        return new Response(raw, {
          status: upstream.status,
          headers: {
            "Content-Type":
              "application/json; charset=utf-8",
            ...CORS
          }
        });
      }

      let result;

      try {
        result = JSON.parse(raw);
      } catch {
        return json({
          ok: false,
          error: "MiMo returned invalid JSON",
          raw: raw.slice(0, 2000)
        }, 502);
      }

      const b64 =
        result?.choices?.[0]?.message?.audio?.data;

      if (!b64) {
        return json({
          ok: false,
          error:
            "MiMo response did not contain audio data",
          response: result
        }, 502);
      }

      return new Response(
        decodeBase64ToBytes(b64),
        {
          headers: {
            ...CORS,
            "Content-Type": "audio/wav",
            "Content-Disposition":
              'inline; filename="mimo-tts.wav"',
            "Cache-Control": "no-store"
          }
        }
      );

    } catch (err) {

      return json({
        ok: false,
        error: String(
          err?.message ||
          err
        )
      }, 500);

    }
  }
};
