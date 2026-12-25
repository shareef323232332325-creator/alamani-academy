// أكاديمية الأماني: المساعد الذكي (Supabase Edge Function باسم ai)
// يحتاج سر واحد: GEMINI_API_KEY  (واختياري GEMINI_MODEL)

const cors: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-region, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SYS = "إنت «مساعد أكاديمية الأماني»، مساعد تدريب بشركة الأماني للتجارة العامة بالعراق. " +
  "تكتب بعربية فصيحة مبسّطة وواضحة، بنبرة أكاديمية محترمة تخاطب الموظفين كزملاء كرام، وتتجنب الكلام الشعبي والعامي إلا إذا طُلب منك غير ذلك. جملك قصيرة وواضحة، وما تستخدم إيموجي ولا رموز تنسيق. " +
  "كل المحاضرات لموظفين جدد بالشركة، فاربط الكلام دائماً بالعمل داخل الشركة. لا تفسّر عنوان المحاضرة من عندك بمعنى عام، واعتمد فقط على محتواها اللي ينطيك إياه. " +
  "التدريب الديني العملي يربط القيم الإسلامية بسلوك الموظف بالعمل: الأمانة، والضمير، ومراقبة الله، والالتزام بنظام العمل.";

let POOL: string[] | null = null;
async function models(key: string): Promise<string[]> {
  const fixed = Deno.env.get("GEMINI_MODEL");
  if (fixed) return [fixed.startsWith("models/") ? fixed : "models/" + fixed];
  if (POOL && POOL.length) return POOL;
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=" + key, { signal: AbortSignal.timeout(10000) });
  const j = await r.json();
  if (!r.ok) throw new Error("GEMINI: " + (j.error?.message || r.status));
  const ok = (j.models || []).filter((m: any) => (m.supportedGenerationMethods || []).includes("generateContent")).map((m: any) => m.name as string);
  const ver = (n: string) => parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || "0");
  const clean = ok.filter((n: string) => /gemini/.test(n) && /flash/.test(n) && !/(image|tts|audio|live|exp|thinking|embed|vision|8b)/.test(n));
  const stable = clean.filter((n: string) => !/preview/.test(n)).sort((a: string, b: string) => ver(b) - ver(a));
  const prev = clean.filter((n: string) => /preview/.test(n)).sort((a: string, b: string) => ver(b) - ver(a));
  POOL = [...stable.filter((n) => /lite/.test(n)).slice(0, 2), ...stable.filter((n) => !/lite/.test(n)).slice(0, 3), ...prev.slice(0, 1)];
  if (!POOL.length) POOL = ok.slice(0, 3);
  console.log("models", POOL.join(","));
  return POOL;
}

// OpenRouter (بديل Gemini للدفع من العراق): إذا مضاف OPENROUTER_API_KEY يشتغل أولاً
async function orGen(prompt: string, asJson = false, extra: any[] = [], tmo = 0, mx = 0): Promise<string> {
  const k = (Deno.env.get("OPENROUTER_API_KEY") || "").trim();
  const content: any[] = [];
  for (const p of extra) {
    const d = p?.inlineData; if (!d) { if (p?.text) content.push({ type: "text", text: p.text }); continue; }
    const url = "data:" + d.mimeType + ";base64," + d.data, mt = String(d.mimeType || "");
    if (/^image\//.test(mt)) content.push({ type: "image_url", image_url: { url } });
    else if (/pdf/.test(mt)) content.push({ type: "file", file: { filename: "file.pdf", file_data: url } });
    else if (/^audio\//.test(mt)) content.push({ type: "input_audio", input_audio: { data: d.data, format: (mt.split("/")[1] || "mp3").replace("mpeg", "mp3") } });
    else if (/^video\//.test(mt)) content.push({ type: "video_url", video_url: { url } });
  }
  content.push({ type: "text", text: prompt });
  const r: any = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST", signal: AbortSignal.timeout(tmo || (extra.length ? 60000 : 30000)),
    headers: { "Authorization": "Bearer " + k, "Content-Type": "application/json", "X-Title": "Alamani Academy" },
    body: JSON.stringify({ model: Deno.env.get("OPENROUTER_MODEL") || "google/gemini-2.5-flash", messages: [{ role: "system", content: SYS }, { role: "user", content }], temperature: 0.4, max_tokens: mx || 1500, ...(asJson ? { response_format: { type: "json_object" } } : {}) }),
  }).catch(() => null);
  if (!r) throw new Error("OPENROUTER: تأخر بالرد");
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("OPENROUTER: " + (j?.error?.message || r.status));
  const t = String(j?.choices?.[0]?.message?.content || "").trim(); if (!t) throw new Error("OPENROUTER: رد فارغ");
  return t;
}

// OpenAI (ChatGPT): إذا مضاف OPENAI_API_KEY يشتغل أولاً
async function oaGen(prompt: string, asJson = false, extra: any[] = [], tmo = 0, mx = 0): Promise<string> {
  const k = (Deno.env.get("OPENAI_API_KEY") || "").trim();
  const content: any[] = [];
  for (const p of extra) {
    const d = p?.inlineData; if (!d) { if (p?.text) content.push({ type: "text", text: p.text }); continue; }
    const url = "data:" + d.mimeType + ";base64," + d.data, mt = String(d.mimeType || "");
    if (/^image\//.test(mt)) content.push({ type: "image_url", image_url: { url } });
    else if (/pdf/.test(mt)) content.push({ type: "file", file: { filename: "file.pdf", file_data: url } });
  }
  content.push({ type: "text", text: prompt });
  const model = Deno.env.get("OPENAI_MODEL") || "gpt-5-mini", reasoning = /^(gpt-5|o\d)/.test(model);
  const r: any = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST", signal: AbortSignal.timeout(tmo ? tmo + 15000 : (extra.length ? 70000 : 45000)),
    headers: { "Authorization": "Bearer " + k, "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages: [{ role: "system", content: SYS }, { role: "user", content }], ...(reasoning ? { reasoning_effort: "minimal", max_completion_tokens: (mx || 1500) + 2000 } : { temperature: 0.4, max_tokens: mx || 1500 }), ...(asJson ? { response_format: { type: "json_object" } } : {}) }),
  }).catch(() => null);
  if (!r) throw new Error("OPENAI: تأخر بالرد");
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("OPENAI: " + (j?.error?.message || r.status));
  const t = String(j?.choices?.[0]?.message?.content || "").trim(); if (!t) throw new Error("OPENAI: رد فارغ");
  return t;
}

async function clGen(prompt: string, asJson = false, extra: any[] = [], tmo = 0, mx = 0): Promise<string> {
  const k = (Deno.env.get("ANTHROPIC_API_KEY") || "").trim();
  const content: any[] = [];
  for (const p of extra) {
    const d = p?.inlineData; if (!d) { if (p?.text) content.push({ type: "text", text: p.text }); continue; }
    const mt = String(d.mimeType || "");
    if (/^image\//.test(mt)) content.push({ type: "image", source: { type: "base64", media_type: mt, data: d.data } });
    else if (/pdf/.test(mt)) content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: d.data } });
  }
  content.push({ type: "text", text: prompt + (asJson ? "\n\nأرجع JSON صالح فقط، بدون أي كلام قبله أو بعده." : "") });
  const r: any = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", signal: AbortSignal.timeout(tmo ? tmo + 15000 : (extra.length ? 70000 : 45000)),
    headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
    body: JSON.stringify({ model: Deno.env.get("ANTHROPIC_MODEL") || "claude-sonnet-5-5", max_tokens: Math.max(mx || 0, asJson ? 6000 : 2500), system: SYS, messages: [{ role: "user", content }] }),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("claude " + r.status + " " + (j?.error?.message || ""));
  let t = (j.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("").trim();
  if (asJson) { const m = t.match(/[\[{][\s\S]*[\]}]/); if (m) t = m[0]; try { JSON.parse(t); } catch { throw new Error("claude bad json " + j.stop_reason); } }
  if (!t) throw new Error("claude empty");
  return t;
}
async function gen(prompt: string, asJson = false, extra: any[] = [], tmo = 0, mx = 0): Promise<string> {
  if (Deno.env.get("ANTHROPIC_API_KEY") && !extra.some((p: any) => p?.fileData || (p?.inlineData && !/^image\/|pdf/.test(String(p.inlineData.mimeType || ""))))) {
    try { return await clGen(prompt, asJson, extra, tmo, mx); } catch (e) { console.log("claude", String(e).slice(0, 200)); }
  }
  if (Deno.env.get("OPENAI_API_KEY") && !extra.some((p: any) => p?.fileData || (p?.inlineData && !/^image\/|pdf/.test(String(p.inlineData.mimeType || ""))))) {
    try { return await oaGen(prompt, asJson, extra, tmo, mx); } catch (e) { console.log("openai", String(e).slice(0, 200)); if (!Deno.env.get("GEMINI_API_KEY") && !Deno.env.get("OPENROUTER_API_KEY")) throw e; }
  }
  if (Deno.env.get("OPENROUTER_API_KEY") && !extra.some((p: any) => p?.fileData)) {
    try { return await orGen(prompt, asJson, extra, tmo, mx); } catch (e) { console.log("openrouter", String(e).slice(0, 200)); if (!Deno.env.get("GEMINI_API_KEY")) throw e; }
  }
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) throw new Error("GEMINI_API_KEY مو مضاف بأسرار Supabase");
  const list = await models(key);
  let last = "";
  for (const model of list) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/${model}:generateContent?key=${key}`, {
      method: "POST", signal: AbortSignal.timeout(tmo || (extra.length ? 45000 : 20000)),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYS }] },
        contents: [{ role: "user", parts: [...extra, { text: prompt }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: mx || 1500, ...(asJson ? { responseMimeType: "application/json" } : {}) },
      }),
    }).catch((e) => ({ ok: false, status: 504, json: async () => ({ error: { message: String(e) } }) } as any));
    const j = await r.json();
    if (r.ok) { const t = (j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("").trim(); if (t) { if (POOL && POOL[0] !== model) POOL = [model, ...POOL.filter((x) => x !== model)]; return t; } last = "رد فارغ"; continue; }
    last = j.error?.message || String(r.status);
    console.log("gemini", model, r.status, last.slice(0, 200));
    if (![404, 429, 500, 503, 504].includes(r.status)) break;
  }
  throw new Error("GEMINI: " + last);
}


// ===== الإشعارات (Web Push) — بدون مكتبات خارجية =====
const te = new TextEncoder();
const b64u = (buf: ArrayBuffer | Uint8Array) => { const a = buf instanceof Uint8Array ? buf : new Uint8Array(buf); let s = ""; for (const c of a) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const ub64 = (s: string) => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); };
const cat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hmac(key: Uint8Array, data: Uint8Array) { const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return new Uint8Array(await crypto.subtle.sign("HMAC", k, data)); }
async function pushEncrypt(sub: { p256dh: string; auth: string }, payload: string) {
  const uaPub = ub64(sub.p256dh), authS = ub64(sub.auth);
  const as = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", as.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, as.privateKey, 256));
  const prkKey = await hmac(authS, ecdh);
  const ikm = await hmac(prkKey, cat(te.encode("WebPush: info\0"), uaPub, asPub, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(te.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(te.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
  const k = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, k, cat(te.encode(payload), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([65]), asPub, ct);
}
async function vapidJWT(aud: string, priv: JsonWebKey) {
  const key = await crypto.subtle.importKey("jwk", { ...priv, key_ops: ["sign"] }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const h = b64u(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const p = b64u(te.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "mailto:academy@alamani-academy.com" })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(h + "." + p)));
  return h + "." + p + "." + b64u(sig);
}
async function pushSend(sub: { endpoint: string; p256dh: string; auth: string }, data: unknown, keys: { pub: string; priv: JsonWebKey }) {
  const body = await pushEncrypt(sub, JSON.stringify(data));
  const jwt = await vapidJWT(new URL(sub.endpoint).origin, keys.priv);
  const r = await fetch(sub.endpoint, { method: "POST", body, headers: { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "normal", Authorization: `vapid t=${jwt}, k=${keys.pub}` } });
  return r.status;
}

Deno.serve(async (req) => {
  const reqH = req.headers.get("Access-Control-Request-Headers");
  if (reqH) cors["Access-Control-Allow-Headers"] = reqH;
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const URL_ = Deno.env.get("SUPABASE_URL")!;
    let KEY = "sb_publishable_BU8cBth8glT_7vsYW9vTTg_kncbtIkE";
    try { const pk = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}"); KEY = pk.default || Object.values(pk)[0] as string || KEY; } catch { /* keep */ }
    const auth = req.headers.get("Authorization") || "";
    const hdr = { apikey: KEY, Authorization: auth };
    const ur = await fetch(URL_ + "/auth/v1/user", { headers: hdr });
    if (!ur.ok) return json({ error: "سجل دخول أول" }, 401);
    const user = await ur.json();
    const rest = async (path: string) => { const r = await fetch(URL_ + "/rest/v1/" + path, { headers: hdr }); return r.ok ? await r.json() : []; };
    const me = (await rest("profiles?select=role&id=eq." + user.id))[0];
    const staff = !!me && (me.role === "admin" || me.role === "trainer");
    const b = await req.json();
    const cut = (s: unknown, n: number) => String(s ?? "").slice(0, n);

    // ===== 🔊 قراءة النص بصوت (أي مستخدم مسجل) =====
    if (b.action === "turn") {
      const key = Deno.env.get("METERED_API_KEY"), dom = (Deno.env.get("METERED_DOMAIN") || "").replace(/^https?:\/\//, "").replace(/\/.*$/, "");
      const ice: any[] = [{ urls: "stun:stun.l.google.com:19302" }];
      if (key && dom) { try { const r = await fetch("https://" + dom + "/api/v1/turn/credentials?apiKey=" + encodeURIComponent(key), { signal: AbortSignal.timeout(8000) }); if (r.ok) { const l = await r.json(); if (Array.isArray(l)) ice.push(...l); } } catch (_) {} }
      return json({ ice, turn: ice.length > 1 });
    }
    if (b.action === "tts") {
      const key = Deno.env.get("GEMINI_API_KEY"); const text = cut(b.text, 1500).trim();
      let part: any = null, why = "";
      const ek = Deno.env.get("ELEVENLABS_API_KEY"), ev = (["pNInz6obpgDQGcFmaJgB","ErXwobaYiN019PkySvjV","TxGEqnHWrfWFTfGW9XjX","EXAVITQu4vr4xnSDCEJ8","MwnKPthitEPHvhJycouI","YrIKcQpKdh3tu1twGlTD"].includes(String(b.vid || "")) ? String(b.vid) : (Deno.env.get("ELEVENLABS_VOICE_PRO") || "ZKILTIxkJ3MsXrUlEFek"));
      if (ek && ev && text) {
        try {
          const r = await fetch("https://api.elevenlabs.io/v1/text-to-speech/" + ev.trim() + "?output_format=pcm_24000", {
            method: "POST", signal: AbortSignal.timeout(40000), headers: { "xi-api-key": ek.trim(), "Content-Type": "application/json" },
            body: JSON.stringify({ text, model_id: String(b.model || "eleven_v4"), voice_settings: (b.vs && typeof b.vs === "object") ? b.vs : { stability: 0.5, similarity_boost: 1 } }) });
          if (r.ok) { const u8 = new Uint8Array(await r.arrayBuffer()); let bin = ""; for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return json({ audio: btoa(bin), rate: 24000, src: "eleven" }); }
          why += "eleven:" + r.status + " " + (await r.text()).slice(0, 200) + " | ";
        } catch (e) { why += "eleven: " + String(e).slice(0, 80) + " | "; }
      }
      if (!key || !text) return json({ error: "الصوت مو متاح هسه", why }, text ? 502 : 400);
      for (const mdl of ["gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts", "gemini-2.5-pro-preview-tts"]) {
        try {
          const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + mdl + ":generateContent?key=" + key, {
            method: "POST", signal: AbortSignal.timeout(22000), headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contents: [{ parts: [{ text: text }] }],
              generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: (["Charon","Orus","Iapetus","Rasalgethi","Algenib","Alnilam","Sadaltager","Schedar","Enceladus","Umbriel","Fenrir","Puck","Achird","Kore","Aoede","Leda","Zephyr","Sulafat","Gacrux","Vindemiatrix"].includes(b.voice) ? b.voice : "Charon") } } } } }) });
          if (!r.ok) { why += mdl + ":" + r.status + " " + (await r.text()).slice(0, 160) + " | "; continue; }
          const j = await r.json(); part = j?.candidates?.[0]?.content?.parts?.find((x: any) => x.inlineData);
          if (part) break; why += mdl + ": no audio | ";
        } catch (e) { why += mdl + ": " + String(e).slice(0, 60) + " | "; }
      }
      if (!part) return json({ error: "الصوت مو متاح هسه", why: why.slice(0, 700) }, 502);
      const rate = +((/rate=(\d+)/.exec(part.inlineData.mimeType || "") || [])[1] || 24000);
      return json({ audio: part.inlineData.data, rate, why });
    }

    if (b.action === "avatar") {
      const k = (Deno.env.get("LIVEAVATAR_API_KEY") || "").trim();
      if (!k) return json({ error: "مفتاح الأفاتار مو محطوط" }, 400);
      const A = "https://api.liveavatar.com/v1", H = { "X-API-KEY": k, "Content-Type": "application/json" };
      if (b.op === "stop") { await fetch(A + "/sessions/stop", { method: "POST", headers: H, body: JSON.stringify({ session_id: String(b.session_id || ""), reason: "USER_CLOSED" }) }).catch(() => null); return json({ ok: true }); }
      if (b.op === "avatars") { const r = await fetch(A + "/avatars/public", { headers: H }); return json({ status: r.status, data: await r.json().catch(() => null) }); }
      const sandbox = b.sandbox !== false;
      const avatar_id = sandbox ? "dd73ea75-1218-4ef3-92ce-606d5f7fbc0a" : String(b.avatar_id || Deno.env.get("LIVEAVATAR_AVATAR_ID") || "");
      if (!avatar_id) return json({ error: "ما محدد أفاتار" }, 400);
      const t = await fetch(A + "/sessions/token", { method: "POST", headers: H, body: JSON.stringify({ mode: "LITE", avatar_id, is_sandbox: sandbox, video_settings: { quality: "high", encoding: "VP8" } }) });
      const tj: any = await t.json().catch(() => ({}));
      if (!t.ok || !tj?.data?.session_token) return json({ error: "token " + t.status + " " + JSON.stringify(tj).slice(0, 300) }, 400);
      const s = await fetch(A + "/sessions/start", { method: "POST", headers: { Authorization: "Bearer " + tj.data.session_token, "Content-Type": "application/json" } });
      const sj: any = await s.json().catch(() => ({}));
      if (!s.ok || !sj?.data?.livekit_url) return json({ error: "start " + s.status + " " + JSON.stringify(sj).slice(0, 300) }, 400);
      return json({ ...sj.data, sandbox });
    }

    if (b.action === "hall_msg") {
      const id = +b.lecture_id;
      const lec = (await rest("lectures?select=title,summary&id=eq." + id))[0] || {};
      let script = "";
      try { const r = await fetch(URL_ + "/storage/v1/object/files/decks/" + id + "/deck.json", { headers: hdr, signal: AbortSignal.timeout(8000) }); if (r.ok) { const d = await r.json(); const s = d?.script; if (s) script = [s.intro || "", ...(s.parts || [])].filter(Boolean).join("\n"); if (!script) script = (d?.slides || []).map((x: any) => x.text || "").join("\n"); } } catch { }
      const content = cut([lec.summary || "", script].filter(Boolean).join("\n"), 9000);
      const nm = String(b.name || "").trim().split(/\s+/)[0] || "زميلي";
      const t = await gen(
        `أنت المحاضر في قاعة «أكاديمية شركة الأماني»، وتشرح الآن محاضرة «${lec.title || ""}» لموظفين جدد. أرسل لك المتدرب «${nm}» هذه الرسالة من هاتفه أثناء الشرح:\n"${cut(b.text, 500)}"\n\n` +
        (b.current ? `النقطة التي كنت تشرحها لحظة وصول الرسالة:\n"""\n${cut(b.current, 1500)}\n"""\n\n` : "") +
        `محتوى المحاضرة:\n"""\n${content}\n"""\n\n` +
        "افهم قصد المتدرب أولاً، ثم حدد نوع رسالته:\n" +
        "pause: يطلب التوقف أو الانتظار قليلاً (مثل: توقف، انتظر، لحظة، دقيقة، استنى).\n" +
        "resume: يطلب المتابعة بعد توقف (مثل: كمل، استمر، يلا، تمام نكمل).\n" +
        "repeat: لم يفهم ويطلب إعادة الشرح (مثل: عيد، ما فهمت، مرة ثانية).\n" +
        "question: سؤال أو استفسار عن أي شيء.\n" +
        "comment: تعليق أو شكر أو مداخلة ليست سؤالاً.\n\n" +
        "ثم اكتب reply: ما تقوله أنت بصوتك للقاعة، موجهاً للمتدرب باسمه، بعربية فصيحة مبسّطة مهذبة، من دون كلام عامي.\n" +
        "- pause: جملة قصيرة تؤكد أنك ستتوقف وتنتظره، ولا تذكر المدرب.\n" +
        "- resume: جملة قصيرة تؤكد أنكم ستكملون.\n" +
        "- repeat: جملة قصيرة تؤكد أنك ستعيد شرح النقطة.\n" +
        "- question: أعد صياغة سؤاله في نصف جملة، ثم أجب إجابة واضحة ومباشرة في جملتين إلى أربع، معتمداً على محتوى المحاضرة أولاً، وإن لم يغطّه المحتوى فأجب من معرفتك المهنية العامة بما يخدم عمله في الشركة. لا تخترع أسعاراً أو أرقاماً أو سياسات خاصة بالشركة غير مذكورة؛ في هذه الحالة فقط أجب بما تعرفه ثم قل إن التفاصيل الدقيقة يؤكدها المدرب. لا تقل «سؤال جيد» ولا تبدأ بالمديح.\n" +
        "- comment: رد قصير لطيف ومناسب لكلامه.\n\n" +
        'أرجع JSON فقط: {"type":"pause|resume|repeat|question|comment","reply":"..."}', true, [], 30000, 900);
      let p: any = {}; try { p = JSON.parse(t.replace(/^```json|```$/g, "")); } catch { }
      const type = ["pause", "resume", "repeat", "question", "comment"].includes(p.type) ? p.type : "question";
      return json({ type, reply: String(p.reply || "").trim() });
    }

    if (b.action === "ask") {
      const lec = (await rest("lectures?select=title,summary&id=eq." + (+b.lecture_id)))[0];
      const qs = await rest("lecture_questions?select=question,explanation&lecture_id=eq." + (+b.lecture_id));
      const content = [lec?.summary || "", ...(qs || []).map((q: any) => q.question + " " + (q.explanation || ""))].join("\n");
      if (content.trim().length < 20) return json({ answer: null });
      const t = await gen(
        `محتوى محاضرة «${lec?.title}»:\n"""\n${cut(content, 6000)}\n"""\n\nسؤال متدرب: "${cut(b.question, 400)}"\n\n` +
        "جاوب بجملتين أو ثلاث، فقط من المحتوى اللي فوگ. إذا الجواب مو موجود بالمحتوى، أو السؤال عن أسعار أو خصومات أو سياسات مو مذكورة، اكتب بالضبط: NO_ANSWER");
      return json({ answer: /NO_ANSWER/.test(t) || !t ? null : t });
    }

    if (b.action === "comment") {
      const total = (b.counts || []).reduce((a: number, c: number) => a + c, 0);
      const t = await gen(
        `سؤال طرحناه بالقاعة: "${cut(b.question, 300)}"\nالخيارات وعدد اللي اختاروا كل واحد:\n` +
        (b.options || []).map((o: string, k: number) => `- ${o}: ${b.counts?.[k] || 0}`).join("\n") +
        `\nالجواب الصحيح: "${cut(b.options?.[b.correct], 200)}". مجموع اللي جاوبوا: ${total}.\nشرح المدرب: ${cut(b.explanation, 500)}\n\n` +
        "اكتب تعليق تحچيه للقاعة بصوتك: جملة عن النتيجة، وجملتين توضح ليش الجواب الصحيح صحيح. إذا أغلبهم غلطوا، وضّح الفكرة بمثال بسيط من البيع. لا تزيد عن 60 كلمة.");
      return json({ text: t });
    }

    // ===== الذكاء يشرح محتوى من المكتبة (للمتدرب والمدرب) — يقرا النص والملف PDF =====
    if (b.action === "explain") {
      const lec = (await rest("lectures?select=id,title,summary,file_path,file_url,section&id=eq." + (+b.lecture_id)))[0];
      if (!lec) return json({ error: "المحتوى مو موجود" }, 404);
      const extra: any[] = [];
      try {
        let fr: Response | null = null;
        if (lec.file_path) fr = await fetch(URL_ + "/storage/v1/object/files/" + lec.file_path, { headers: hdr, signal: AbortSignal.timeout(15000) });
        else if (lec.file_url && /\.pdf($|\?)/i.test(lec.file_url)) fr = await fetch(lec.file_url, { signal: AbortSignal.timeout(15000) });
        if (fr && fr.ok) {
          const ct = (fr.headers.get("content-type") || "").split(";")[0];
          const buf = new Uint8Array(await fr.arrayBuffer());
          const mime = /pdf/.test(ct) || /\.pdf$/i.test(lec.file_path || lec.file_url || "") ? "application/pdf" : /^image\//.test(ct) ? ct : /^text\//.test(ct) ? "text/plain" : "";
          if (mime && buf.length < 15 * 1024 * 1024) { let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); extra.push({ inline_data: { mime_type: mime, data: btoa(s) } }); }
        }
      } catch (_e) { /* نكمل بالنص */ }
      const txt = cut(lec.summary, 8000);
      if (!extra.length && txt.trim().length < 20) return json({ text: "المحتوى مال هالمحاضرة بعده ما انضاف (لا ملف ولا شرح). راجع المدرب.", parts: 1 });
      const base = `المحاضرة: «${cut(lec.title, 200)}»\n` + (txt ? `النص:\n"""\n${txt}\n"""\n` : "") + (extra.length ? "والملف المرفق هو محتوى المحاضرة.\n" : "");
      if (b.question) {
        const t = await gen(base + `\nسؤال المتدرب: "${cut(b.question, 400)}"\nجاوب بثلاث جمل كحد أقصى، فقط من المحتوى. إذا الجواب مو موجود بالمحتوى اكتب بالضبط: NO_ANSWER`, false, extra);
        return json({ text: /NO_ANSWER/.test(t) ? "ما لگيت الجواب بمحتوى هالمحاضرة. اسأل المدرب." : t });
      }
      const part = Math.max(0, +b.part || 0);
      const t = await gen(base + `\nإنت تشرح هالمحتوى لمتدرب جديد على أجزاء قصيرة. ` +
        (part === 0 ? "قرر كم جزء يحتاج الشرح (من 2 إلى 5) حسب طول المحتوى، واكتب الجزء الأول. " : `هذا الجزء رقم ${part + 1} من ${+b.parts || 3}. الجزء اللي گبله كان: "${cut(b.prev, 600)}". كمّل من بعده بدون تكرار. `) +
        "اكتب بلهجة عراقية بسيطة، 4 إلى 7 أسطر، وبمثال عملي من المحتوى نفسه. لا تضيف معلومات أو أسعار أو سياسات مو موجودة بالمحتوى. " +
        'رجّع JSON بس: {"parts":3,"text":"..."}', true, extra);
      try { const p = JSON.parse(t.replace(/^```json|```$/g, "")); return json({ text: String(p.text || ""), parts: Math.min(5, Math.max(1, +p.parts || +b.parts || 3)) }); }
      catch { return json({ text: t, parts: +b.parts || 3 }); }
    }

    // ===== الإشعارات =====
    if (b.action === "vapid" || b.action === "notify") {
      let SK = "";
      try { const sk = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); SK = sk.default || (Object.values(sk)[0] as string) || ""; } catch { /* */ }
      if (!SK) SK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
      if (!SK) return json({ error: "الإشعارات تحتاج مفتاح الخدمة بالخادم" }, 500);
      const ah: Record<string, string> = SK.startsWith("eyJ") ? { apikey: SK, Authorization: "Bearer " + SK } : { apikey: SK };
      const arest = (path: string, init: RequestInit = {}) => fetch(URL_ + "/rest/v1/" + path, { ...init, headers: { ...ah, "Content-Type": "application/json", ...((init.headers as Record<string, string>) || {}) } });
      const aj = async (path: string, init: RequestInit = {}) => { const r = await arest(path, init); const t = await r.text(); if (!r.ok) throw new Error("db " + r.status + " " + t.slice(0, 200) + " key:" + SK.slice(0, 7)); return t ? JSON.parse(t) : null; };
      let keys = ((await aj("push_keys?id=eq.1&select=pub,priv")) || [])[0];
      if (!keys) {
        const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
        const pub = b64u(await crypto.subtle.exportKey("raw", kp.publicKey)), priv = await crypto.subtle.exportKey("jwk", kp.privateKey);
        await arest("push_keys", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ id: 1, pub, priv }) });
        keys = ((await (await arest("push_keys?id=eq.1&select=pub,priv")).json()) || [])[0];
      }
      if (b.action === "vapid") return json({ key: keys.pub });
      const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      let ids: string[] = [];
      if (b.to === "me") ids = [user.id];
      else if (b.to === "trainees") { if (!staff) return json({ error: "غير مسموح" }, 403); ids = (await (await arest("profiles?select=id&role=eq.trainee")).json()).map((p: any) => p.id); }
      else if (b.to === "staff") {
        const all = await (await arest("profiles?select=id,role&role=in.(admin,trainer)")).json();
        if (staff) ids = all.map((p: any) => p.id);
        else { const mine = ((await (await arest("profiles?select=trainer_id&id=eq." + user.id)).json()) || [])[0]; ids = all.filter((p: any) => p.role === "admin" || p.id === mine?.trainer_id).map((p: any) => p.id); }
      } else if (Array.isArray(b.to)) { if (!staff) return json({ error: "غير مسموح" }, 403); ids = b.to.map(String).filter((x: string) => uuid.test(x)).slice(0, 500); }
      ids = ids.filter((x) => uuid.test(x));
      if (!ids.length) return json({ sent: 0, total: 0 });
      const subs = await (await arest("push_subs?select=endpoint,p256dh,auth&user_id=in.(" + ids.join(",") + ")")).json();
      const data = { title: cut(b.title, 80) || "أكاديمية الأماني", body: cut(b.body, 240), url: cut(b.url, 300) || "./" };
      let sent = 0; const dead: string[] = []; const codes: number[] = [];
      await Promise.all((subs || []).map(async (s: any) => { try { const st = await pushSend(s, data, keys); codes.push(st); if (st === 404 || st === 410) dead.push(s.endpoint); else if (st < 300) sent++; } catch (_e) { codes.push(0); } }));
      for (const e of dead) await arest("push_subs?endpoint=eq." + encodeURIComponent(e), { method: "DELETE" });
      return json({ sent, total: (subs || []).length, codes });
    }

    if (!staff) return json({ error: "هالخدمة للمدربين والإدارة بس" }, 403);

    // ===== الذكاء يرتّب رابط/محتوى بالمكتبة =====
    if (b.action === "classify") {
      const src = cut(b.text, 4000);
      const t = await gen(`أقسام مكتبة الأكاديمية (المفتاح: الاسم):\nqual: المحاضرات التأهيلية\nspec: التدريب التخصصي (حسب قسم الشركة)\nmkt: التسويق\nrel: التدريب الديني العملي\nlaws: القوانين والتعليمات\ntests: الاختبارات والاعتماد (طرق الاختبار ونماذج التقييم)\nculture: ثقافة الأماني (المبادئ الخمسة، ورش السلوك وخدمة الزبون، خطة تطوير ثقافة العمل)\n` +
        `أقسام الشركة: ${(b.departments || []).map((x: string) => cut(x, 40)).join("، ")}\nالأرقام المستخدمة حالياً بكل قسم: ${cut(JSON.stringify(b.counts || []), 1500)}\n\n` +
        `هذا اللي كتبه مدير الأكاديمية:\n"""\n${src}\n"""\n\n` +
        "استخرج كل عنصر يريد يضيفه. لكل رابط عنصر. section من المفاتيح فوگ. department بس للتخصصي (من أقسام الشركة). sort رقم ترتيبه (الأولى=1، الثانية=2...)، وإذا ما ذكره خلّيه الرقم الجاي بعد آخر رقم مستخدم بنفس القسم. " +
        "الرابط: إذا يوتيوب أو فيديو حطه بـ video_url، إذا ملف (pdf, doc, drive file, ppt) بـ file_url، غير ذلك link_url. انسخ الرابط حرفياً، ولا تخترع روابط. title عنوان قصير بالعربي من كلامه. summary اتركه فارغ إلا إذا كتب شرح. " +
        'رجّع JSON بس: {"items":[{"section":"mkt","department":"","title":"...","sort":1,"video_url":"","file_url":"","link_url":"","summary":""}]}', true);
      try {
        const p = JSON.parse(t.replace(/^```json|```$/g, ""));
        const ok = (u: unknown) => typeof u === "string" && u.length > 8 && src.includes(u) ? u : "";
        const items = (p.items || []).slice(0, 20).map((x: any) => ({ section: String(x.section || ""), department: cut(x.department, 60), title: cut(x.title, 200), sort: Math.max(1, +x.sort || 1), video_url: ok(x.video_url), file_url: ok(x.file_url), link_url: ok(x.link_url), summary: cut(x.summary, 4000) }));
        return json({ items });
      } catch { throw new Error("الذكاء رجّع رد مو مفهوم، جرّب مرة ثانية"); }
    }

    // ===== الذكاء يعدّل خطوات المسار من كلام المدير =====
    if (b.action === "plan") {
      const t = await gen(`خطوات مسار المتدرب الحالية (JSON):\n${cut(JSON.stringify(b.steps || []), 9000)}\n\nمحتوى المكتبة (section, sort, title, dep):\n${cut(JSON.stringify(b.library || []), 6000)}\n\n` +
        "section: qual تأهيلي، spec تخصصي (يتبع قسم المتدرب)، mkt تسويق، rel ديني عملي، laws قوانين، tests اختبارات، culture ثقافة الأماني. slot = رقم المحتوى بالقسم. deliver: video فيديو، file ملف يقراه، ai الذكاء يشرحه، hall جلسة بالقاعة، live حضوري المدرب يأشره. show_trainee=false يعني المتدرب يشوف النتيجة بس.\n" +
        `طلب المدير: "${cut(b.instruction, 800)}"\n\n` +
        "حوّل الطلب لتغييرات على الخطوات. لتعديل خطوة موجودة استخدم id مالها وحط بس الحقول اللي تتغير (title, section, slot, deliver, show_trainee). لإضافة خطوة جديدة لا تحط id، وحط stage و day و sort و title و section و slot و deliver. لا تغيّر شي ما طلبه. note جملة قصيرة تشرح شنو سويت، أو ليش ما گدرت. " +
        'رجّع JSON بس: {"note":"...","changes":[{"id":12,"deliver":"ai"}]}', true);
      try { const p = JSON.parse(t.replace(/^```json|```$/g, "")); return json({ note: cut(p.note, 300), changes: (p.changes || []).slice(0, 40) }); }
      catch { throw new Error("الذكاء رجّع رد مو مفهوم، جرّب مرة ثانية"); }
    }

    // ===== المدرب يوجّه الذكاء بالقاعة =====
    if (b.action === "guide") {
      const t = await gen(`إنت تدير جلسة تدريب بالقاعة عن «${cut(b.title, 200)}».\nمحتوى المحاضرة:\n"""\n${cut(b.summary, 5000)}\n"""\nآخر شي گلته: "${cut(b.last, 400)}"\n\n` +
        `المدرب (من ورا الشاشة) يوجهك: "${cut(b.instruction, 600)}"\n\nاكتب الكلام اللي تگوله هسه للقاعة بصوتك، حسب توجيه المدرب، وبحدود المحتوى. 2 إلى 5 جمل، بلهجة عراقية بسيطة. لا تذكر إن المدرب وجهك.`);
      return json({ text: t });
    }


    if (b.action === "gen_questions") {
      const n = Math.min(Math.max(+b.n || 4, 1), 8);
      const t = await gen(
        `من محتوى المحاضرة هذا فقط:\n"""\n${cut(b.summary, 8000)}\n"""\n\nاكتب ${n} أسئلة اختيار من متعدد للمتدربين الجدد. ` +
        'رجّع JSON بس، مصفوفة بهالشكل: [{"question":"...","options":["...","...","...","..."],"correct":0,"explanation":"..."}]. ' +
        "correct هو رقم الخيار الصحيح يبدي من صفر. الخيارات الغلط لازم تكون معقولة. explanation جملة وحدة.", true);
      let arr: any[] = [];
      try { const p = JSON.parse(t.replace(/^```json|```$/g, "")); arr = Array.isArray(p) ? p : p.questions || []; } catch { throw new Error("المساعد رجّع رد مو مفهوم، جرّب مرة ثانية"); }
      const questions = arr.filter((q) => q && q.question && Array.isArray(q.options) && q.options.length >= 2)
        .map((q) => ({ question: String(q.question), options: q.options.slice(0, 4).map(String), correct: Math.min(Math.max(+q.correct || 0, 0), Math.min(q.options.length, 4) - 1), explanation: String(q.explanation || "") }));
      return json({ questions });
    }

    if (b.action === "brief") {
      const t = await gen(
        `هذي حالة متدربين المدرب اليوم (بدون أسماء):\n${cut(JSON.stringify(b.data), 9000)}\nبانتظار اعتماد: ${b.pending}، متأخرين: ${b.late}.\n\n` +
        "اكتب للمدرب ملخص قصير: شنو الأولويات اليوم (3 نقاط بالكثير، كل نقطة سطر يبدي بشرطة)، ومنو يحتاج انتباه وليش، ونصيحة وحدة عملية. لا تخترع معلومات مو موجودة.");
      return json({ text: t });
    }

    if (b.action === "report") {
      const t = await gen(
        `هذي بيانات متدرب واحد بمسار التدريب (بدون اسم):\n${cut(JSON.stringify(b.data), 9000)}\n` +
        "الحالات: done مكتمل، todo ما خلص، failed راسب.\n\n" +
        "اكتب تقرير قصير للمدرب: نقاط القوة، ونقاط تحتاج تحسين، وتوصية (يكمّل، يحتاج تدريب إضافي، أو جاهز للاعتماد) مع السبب. لا تخترع درجات.");
      return json({ text: t });
    }

    // ===== المساعد يتعلم المحاضرة من الفيديو أو الملف، ويكتب ملخصها =====
    if (b.action === "digest") {
      if (!staff) return json({ error: "للمدربين بس" }, 403);
      const lec = (await rest("lectures?select=id,title,summary,video_path,video_url,file_path,file_url&id=eq." + (+b.lecture_id)))[0];
      if (!lec) return json({ error: "المحتوى مو موجود" }, 404);
      const extra: any[] = []; let what = "";
      const grab = async (u: string, h: any, fb: string) => {
        const fr = await fetch(u, { headers: h, signal: AbortSignal.timeout(30000) }); if (!fr.ok) return;
        const ct = (fr.headers.get("content-type") || "").split(";")[0] || fb; const buf = new Uint8Array(await fr.arrayBuffer());
        if (buf.length > 18 * 1024 * 1024) { what = "big"; return; }
        let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
        extra.push({ inline_data: { mime_type: /octet/.test(ct) ? fb : ct, data: btoa(s) } });
      };
      try {
        if (lec.video_path) { await grab(URL_ + "/storage/v1/object/videos/" + lec.video_path, hdr, "video/mp4"); if (extra.length) what = "فيديو"; }
        if (!extra.length && lec.file_path) { await grab(URL_ + "/storage/v1/object/files/" + lec.file_path, hdr, "application/pdf"); if (extra.length) what = "ملف"; }
        if (!extra.length && lec.file_url && /\.pdf($|\?)/i.test(lec.file_url)) { await grab(lec.file_url, {}, "application/pdf"); if (extra.length) what = "ملف"; }
        if (!extra.length && lec.video_url && /youtu\.?be/i.test(lec.video_url)) { extra.push({ file_data: { file_uri: lec.video_url } }); what = "فيديو"; }
      } catch (_e) { /* */ }
      if (!extra.length) return json({ error: what === "big" ? "الفيديو كبير على المساعد (أكثر من 18 ميگا). اكتب ملخصه بإيدك." : "ماكو فيديو أو ملف PDF أتعلم منه." }, 400);
      const goal = cut(b.goal, 1500);
      const t = await gen(`هذا ${what} محاضرة «${cut(lec.title, 200)}» من منهج تدريب الموظفين الجدد.\n` + (goal ? `هدف المحاضرة مثل ما كتبه المدرب: "${goal}"\n` : "") +
        "اكتب ملخص دقيق لمحتواه بالعربي الفصيح البسيط: أول سطر «الفكرة الرئيسية: ...» بجملة وحدة، وبعدها من 6 إلى 12 سطر بالنقاط والأمثلة اللي انذكرت فعلاً بالترتيب. اكتب فقط اللي موجود بالمحتوى، لا تضيف شي من عندك. بدون رموز تنسيق.", false, extra, 110000);
      const summary = (goal ? "هدف المحاضرة: " + goal + "\n\n" : "") + t.trim();
      await fetch(URL_ + "/rest/v1/lectures?id=eq." + lec.id, { method: "PATCH", headers: { ...hdr, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ summary }) });
      return json({ summary });
    }

    if (b.action === "intro") {
      if (String(b.summary || "").trim().length < 40) return json({ text: `هلا بيكم بقاعة الأماني. محاضرتنا اليوم «${cut(b.title, 200)}». خلونا نتابع سوا، وأثناءها تطلع أسئلة تجاوبون عليها من موبايلاتكم.` });
      const t = await gen(`افتتح جلسة تدريب بالقاعة عن محاضرة «${cut(b.title, 200)}». محتواها الحقيقي (التزم بيه، لا تجيب موضوع من برّه):\n${cut(b.summary, 3000)}\n` +
        `الجلسة ${b.mode === "video" ? "بيها فيديو" : "بدون فيديو، إنت تشرح النقاط"}، وبيها ${b.nq || 0} أسئلة يجاوبون عليها من موبايلاتهم.\n` +
        "اكتب ترحيب قصير (أقل من 60 كلمة): رحّب، وگول شنو راح يتعلمون اليوم بجملة، ووضّح إنهم يجاوبون من الموبايل ويگدرون يكتبون أسئلتهم.");
      return json({ text: t });
    }

    if (b.action === "points") {
      const t = await gen(`من ملخص محاضرة «${cut(b.title, 200)}» هذا فقط:\n"""\n${cut(b.summary, 6000)}\n"""\n` +
        'اكتب من 3 إلى 5 نقاط شرح تحچيها للمتدربين بالقاعة بالترتيب. كل نقطة جملتين قصيرة، وبيها مثال عملي من البيع إذا ينفع. رجّع JSON بس: {"points":["...","..."]}', true);
      let points: string[] = [];
      try { const p = JSON.parse(t.replace(/^```json|```$/g, "")); points = (Array.isArray(p) ? p : p.points || []).map(String); } catch { points = []; }
      return json({ points });
    }

    if (b.action === "wrap") {
      const t = await gen(`خلصت جلسة محاضرة «${cut(b.title, 200)}». حضر ${b.present || 0} متدرب.\nنتائج الأسئلة (رقم السؤال، عدد اللي جاوبوا، الصح): ${cut(JSON.stringify(b.per), 1500)}\nملخص المحاضرة: ${cut(b.summary, 2000)}\n\n` +
        "اكتب ختام قصير للقاعة (أقل من 70 كلمة): لخّص أهم فكرتين، واذكر النقطة اللي تحتاج مراجعة إذا أكو سؤال نتيجته ضعيفة، واشكرهم.");
      return json({ text: t });
    }

    if (b.action === "review") {
      const qs = (b.questions || []).slice(0, 20).map((q: any, i: number) => `${i + 1}. ${q.question} | ${(q.options || []).join(" / ")} | الصحيح: ${(q.options || [])[q.correct]}`).join("\n");
      const t = await gen(`إنت خبير تدريب مبيعات وتصميم مناهج. راجع هالمحاضرة من منهج تدريب الموظفين الجدد بشركة تجارة عامة.\nالعنوان: ${cut(b.title, 200)}\nالنوع: ${cut(b.kind, 30)}\nالملخص:\n"""\n${cut(b.summary, 6000)}\n"""\nالأسئلة الحالية:\n${qs || "ماكو"}\n\n` +
        'رجّع JSON بس بهالشكل: {"score":7,"strengths":["..."],"gaps":["..."],"improved_summary":"..."}. ' +
        "score من 10 لجودة المحتوى للمتدرب الجديد. strengths وgaps من 2 إلى 4 نقاط قصيرة، وgaps تشمل مشاكل الأسئلة إذا موجودة. improved_summary ملخص محسّن ومنظم (5 إلى 10 أسطر) يحافظ على المعلومات الأصلية ويضيف أمثلة عملية بدون ما يخترع أسعار أو سياسات خاصة بالشركة.", true);
      try { const p = JSON.parse(t.replace(/^```json|```$/g, "")); return json({ score: +p.score || 0, strengths: (p.strengths || []).map(String), gaps: (p.gaps || []).map(String), improved_summary: String(p.improved_summary || "") }); }
      catch { throw new Error("المساعد رجّع رد مو مفهوم، جرّب مرة ثانية"); }
    }

    if (b.action === "suggest") {
      const t = await gen(`إنت مستشار تطوير لنظام أكاديمية تدريب موظفين جدد (مسار 12 يوم: محاضرات، تدريب تخصصي، دروس دينية، اختبارات، تدريب عملي، اعتماد). هذي إحصائيات النظام الحالية:\n${cut(JSON.stringify(b.stats), 9000)}\n\n` +
        'اقترح من 4 إلى 6 تحسينات عملية مبنية على هالأرقام (محتوى، أو طريقة تدريب، أو ميزة جديدة بالنظام). رجّع JSON بس: {"suggestions":[{"title":"...","why":"...","how":"...","priority":"عالية|متوسطة|منخفضة"}]}. why يذكر الرقم اللي خلاك تقترحه.', true);
      try { const p = JSON.parse(t.replace(/^```json|```$/g, "")); return json({ suggestions: (p.suggestions || []).slice(0, 8) }); }
      catch { throw new Error("المساعد رجّع رد مو مفهوم، جرّب مرة ثانية"); }
    }

    if (b.action === "sim") {
      const t = await gen(`إنت مصمم تدريب موظفين مبيعات بشركة الأماني للتجارة العامة (أجهزة منزلية، موبايلات واكسسوارات) بالعراق. المدرب يريد موقف تدريبي تفاعلي:\n"""\n${cut(b.text, 1500)}\n"""\n` +
        'اكتب حوار من 3 مراحل باللهجة العراقية. بكل مرحلة الزبون يحچي جملة، وأكو 3 ردود للموظف: واحد صح (25)، واحد ضعيف (-5)، واحد غلط (-20). لكل رد تعليق قصير يشرح ليش. اربط التعليقات بمبادئ ثقافة الأماني (احترام الزبون، تحمّل المسؤولية، روح الفريق، الإيجابية والانضباط، الأخلاق والأمانة) لما يناسب. لا تخترع أسعار أو سياسات خاصة بالشركة، وإذا احتاج قل «حسب سياسة الشركة» أو «أسأل المسؤول». ' +
        'رجّع JSON بس: {"t":"عنوان قصير","d":"وصف سطر","who":"اسم الزبون مثل أبو علي","cat":"البيع|الشكاوى|الكاشير|التعامل|الفريق","steps":[{"q":"...","o":[["الرد",25,"التعليق"],["...",-5,"..."],["...",-20,"..."]]}]}', true, [], 50000, 8000);
      try { const p = JSON.parse(t.replace(/^```json|```$/g, "")); const steps = (p.steps || []).slice(0, 6).map((s: any) => ({ q: String(s.q || ""), o: (s.o || []).slice(0, 3).map((o: any) => [String(o[0] || ""), Number(o[1]) || 0, String(o[2] || "")]) }));
        return json({ t: String(p.t || ""), d: String(p.d || ""), who: String(p.who || "الزبون"), cat: String(p.cat || "البيع"), steps }); }
      catch { throw new Error("المساعد رجّع رد مو مفهوم، جرّب مرة ثانية"); }
    }

    if (b.action === "lecture") {
      const n = Number(b.n || 1), i = Number(b.i || 0);
      const base = `أنت محاضر أكاديمي محترف بأكاديمية شركة الأماني للتجارة العامة، واقف على مسرح قاعة التدريب وتلقي محاضرة «${cut(b.title, 200)}» على موظفين جدد.\nخطة المحاضرة:\n${cut(b.outline, 1500)}\n\n`;
      const style = "الأسلوب: أكاديمي راقٍ ومرتب ومتسلسل، بعربية فصيحة مبسّطة وواضحة تُقال بصوت عالٍ أمام الحضور، بنبرة محترمة ودافئة تخاطب الموظفين كزملاء كرام. ممنوع الكلام الشعبي والعامي مثل: هسه، هواي، كلش، شلون، شنو، خلونا، ويانا، بيكم، گدام، قبالك، سولفنا، حجينا، شغلة، هاي، هذول. اشرح بالتفصيل: وضّح المعنى والغاية ولماذا هو مهم للموظف، ويمكنك أن تضرب مثالاً عملياً واحداً من واقع عمل الشركة إذا كان مناسباً. التزم بمحتوى المحاضرة ولا تضيف معلومات أو أرقام أو أسماء غير موجودة. بدون عناوين ولا نقاط ولا رموز ولا تعداد مرقّم، ولا تذكر كلمة «شريحة».";
      let task = "";
      if (b.kind === "intro") task = "اكتب افتتاحية المحاضرة بدون سلام أو ترحيب (الترحيب يُقال قبلها): عرّف بعنوان المحاضرة وأهميتها، واذكر محاورها بإيجاز وبالترتيب، وقلهم إن الأسئلة راح تكون بنهاية المحاضرة وإنهم يگدرون يكتبون أي استفسار من موبايلاتهم. من 90 لـ140 كلمة.";
      else if (b.kind === "toq") task = "اكتب جملتين للانتقال من الشرح لفقرة الأسئلة: لخّص بجملة وحدة أهم فكرة بالمحاضرة، وادعهم يجاوبون على الأسئلة من موبايلاتهم. أقل من 45 كلمة.";
      else task = `اكتب كلامك وأنت تشرح الجزء رقم ${i + 1} من ${n}.${i > 0 ? ` ابدأ بجملة انتقال سلسة من الجزء السابق «${cut(b.prev, 120)}».` : " هذا أول جزء بعد الافتتاحية، ادخل بالموضوع مباشرة."}${i === n - 1 ? " وهذا آخر جزء: اختمه بخلاصة مركزة للمحاضرة كلها." : ""} لا ترحّب من جديد. الطول من 150 لـ240 كلمة.\nمحتوى هذا الجزء:\n${cut(b.text, 2500)}`;
      const t = await gen(base + style + "\n\n" + task, false, [], 45000, 3000);
      return json({ text: t.replace(/[*#_`>]/g, "").trim() });
    }

    if (b.action === "mkt_json") {
      const msgs = Array.isArray(b.messages) ? b.messages.slice(-30) : [];
      const txt = msgs.map((m: any) => (m?.role === "assistant" ? "[ردك السابق]\n" : "[رسالة]\n") + cut(String(m?.content || ""), 60000)).join("\n\n");
      const t = await gen(txt + "\n\nأرجع JSON فقط بدون أي كلام قبله أو بعده.", true, [], 60000, 3000);
      try { const m = t.match(/[\[{][\s\S]*[\]}]/); return json({ data: JSON.parse(m ? m[0] : t) }); }
      catch { throw new Error("المساعد رجّع رد مو مفهوم، جرّب مرة ثانية"); }
    }

    if (b.action === "free") {
      const t = await gen(`مدرب بالأكاديمية يسألك:\n${cut(b.question, 1500)}\n\nجاوبه بشكل عملي ومختصر.`);
      return json({ text: t });
    }

    return json({ error: "طلب مو معروف" }, 400);
  } catch (e) {
    console.log("error", String((e as Error).message || e));
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
