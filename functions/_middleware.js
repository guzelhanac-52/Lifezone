// Giriş kapısı: siteye (uygulama kodu dahil) yalnızca Ahmet'in Supabase hesabıyla giriş yapan erişir.
// Giriş başarılıysa 1 yıllık imzalı çerez verilir ve oturum uygulamaya devredilir (tek giriş).
import { SUPABASE_URL, SUPABASE_KEY, GATE_SECRET } from '../lib/lz-config.js';

const COOKIE = 'lz_gate';
const YEAR = 365 * 24 * 3600;
// Girişsiz açılabilenler: giriş sayfası ve ana ekran simgesi/manifesti (iOS bunları çerezsiz ister).
const OPEN = new Set(['/login', '/logout', '/manifest.webmanifest', '/apple-touch-icon.png', '/apple-touch-icon-precomposed.png', '/icon-192.png', '/icon-512.png', '/favicon.ico']);

const enc = new TextEncoder();
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(msg));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' }[c]));
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
function readCookie(req, name) {
  const m = (req.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : null;
}
async function valid(req, secret) {
  const v = readCookie(req, COOKIE);
  if (!v) return false;
  const [exp, uid, sig] = v.split('.');
  if (!exp || !uid || !sig || Number(exp) < Date.now() / 1000) return false;
  return same(sig, await hmac(secret, exp + '.' + uid));
}

const LOGIN_HTML = `<!doctype html><html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Lifezone"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest"><title>Lifezone</title>
<style>
:root{--bg:#f6f3ee;--fg:#1d1b18;--muted:#6b665e;--card:#fff;--line:#e6e1d8;--accent:#c2413a}
@media (prefers-color-scheme:dark){:root{--bg:#151412;--fg:#f2efe9;--muted:#a19b91;--card:#211f1c;--line:#34312c}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:var(--bg);color:var(--fg);font:16px/1.4 -apple-system,system-ui,sans-serif;display:grid;place-items:center;padding:16px}
form{width:100%;max-width:380px}h1{text-align:center;font-size:30px;margin:0 0 22px}
.g{background:var(--card);border-radius:16px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.08)}
label{display:flex;align-items:center;gap:10px;padding:0 14px;min-height:52px}label+label{border-top:1px solid var(--line)}
label span{width:72px;color:var(--muted);font-size:14px}input{flex:1;border:0;background:none;color:inherit;font:inherit;font-size:16px;padding:12px 0;outline:none;min-width:0}
button{margin-top:16px;width:100%;border:0;border-radius:12px;padding:14px;font:inherit;font-weight:700;background:var(--accent);color:#fff}
button:disabled{opacity:.5}p{color:var(--accent);font-size:14px;min-height:20px;margin:10px 4px 0}
</style></head><body>
<form id="f"><h1>Lifezone</h1><div class="g">
<label><span>E-posta</span><input id="e" type="email" autocomplete="username" required></label>
<label><span>Şifre</span><input id="p" type="password" autocomplete="current-password" required></label></div>
<button id="b">Giriş yap</button><p id="m"></p></form>
<script>
document.getElementById('f').onsubmit=async function(ev){ev.preventDefault();var b=document.getElementById('b'),m=document.getElementById('m');b.disabled=true;m.textContent='';
try{var r=await fetch('/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:document.getElementById('e').value.trim(),password:document.getElementById('p').value})});
var j=await r.json();if(!r.ok)throw new Error(j.error||'x');try{sessionStorage.setItem('lz.handoff',JSON.stringify({access_token:j.access_token,refresh_token:j.refresh_token}))}catch(e){}
location.replace('/');}catch(e){m.textContent=e.message==='bad'?'E-posta ya da şifre yanlış.':'Giriş yapılamadı, bağlantını kontrol et.';b.disabled=false;}};
</script></body></html>`;

const json = (obj, status, headers = {}) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });

export async function onRequest(ctx) {
  const { request, env, next } = ctx;
  const secret = (env && env.GATE_SECRET) || GATE_SECRET;
  const url = new URL(request.url);
  const p = url.pathname;

  if (p === '/login' && request.method === 'POST') {
    let body;
    try { body = await request.json(); } catch (e) { return json({ error: 'bad' }, 400); }
    const r = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
      body: JSON.stringify({ email: String(body.email || ''), password: String(body.password || '') }),
    });
    if (!r.ok) return json({ error: r.status === 400 || r.status === 401 ? 'bad' : 'down' }, 401);
    const t = await r.json();
    const exp = Math.floor(Date.now() / 1000) + YEAR;
    const uid = (t.user && t.user.id) || 'u';
    const val = exp + '.' + uid + '.' + (await hmac(secret, exp + '.' + uid));
    return json({ access_token: t.access_token, refresh_token: t.refresh_token }, 200, {
      'Set-Cookie': `${COOKIE}=${val}; Path=/; Max-Age=${YEAR}; HttpOnly; Secure; SameSite=Lax`,
    });
  }
  if (p === '/logout') {
    return new Response(null, { status: 302, headers: { Location: '/login', 'Set-Cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` } });
  }
  if (p === '/login') {
    if (await valid(request, secret)) return Response.redirect(url.origin + '/', 302);
    return new Response(LOGIN_HTML, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
  }
  if (OPEN.has(p)) return next();
  if (await valid(request, secret)) return next();
  // Girişsiz: sayfa istenmişse giriş ekranı, dosya istenmişse 401.
  const wantsPage = (request.headers.get('Accept') || '').includes('text/html');
  if (wantsPage) return Response.redirect(url.origin + '/login', 302);
  return new Response('Giriş gerekli', { status: 401, headers: { 'Cache-Control': 'no-store' } });
}
