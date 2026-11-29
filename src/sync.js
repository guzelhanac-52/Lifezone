/* Kendi sitesinde (GitHub Pages) veri deposu, anahtar girişi ve yedek (dışa/içe aktarma).
   Kayıtlar Ahmet'in GİZLİ GitHub deposunda (varsayılan guzelhanac-52/lifezone-data) durur:
   her koleksiyon data/<koleksiyon>.json dosyası. Uygulama, yalnızca o depoya yetkili kişisel
   erişim anahtarıyla (fine-grained token, Contents: Read and write) okur/yazar. Anahtar yalnızca bu cihazda saklanır.
   Artifact sürümünde window.LZ_CONFIG yoktur; o zaman bu dosyadaki bulut kısmı hiç çalışmaz, yalnızca yedek işlevleri kullanılır. */

const GH_AUTH = 'lifezone.gh.auth';
const GH_CACHE = 'lifezone.gh.cache';
const GH_QUEUE = 'lifezone.gh.queue';
const GH_API = 'https://api.github.com';

/** UTF-8 metni base64'e (ve geri). */
const b64 = {
  enc(text) {
    const bytes = new TextEncoder().encode(text);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  },
  dec(b) {
    const s = atob(b.replace(/\s/g, ''));
    const bytes = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  },
};

const GH = {
  auth: null, // { token, repo: 'sahip/depo' }
  async req(path, opts = {}) {
    const r = await fetch(GH_API + path, {
      ...opts,
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + this.auth.token, 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) },
    });
    if (r.status === 401) { const e = new Error('auth'); e.code = 'auth'; throw e; }
    return r;
  },
  /** Depoyu doğrular: var mı, gizli mi, yazılabilir mi. */
  async check(auth) {
    this.auth = auth;
    const r = await this.req('/repos/' + auth.repo);
    if (r.status === 404) { const e = new Error('Veri deposu bulunamadı ya da anahtar bu depoya yetkili değil.'); e.code = 'repo'; throw e; }
    if (!r.ok) { const e = new Error('GitHub\'a ulaşılamadı (' + r.status + ').'); e.code = 'net'; throw e; }
    const j = await r.json();
    if (!j.private) { const e = new Error('Veri deposu herkese açık! Kayıtların görünmesin diye bu depo "Private" olmalı.'); e.code = 'public'; throw e; }
    if (j.permissions && !j.permissions.push) { const e = new Error('Anahtarın bu depoya yazma izni yok (Contents: Read and write olmalı).'); e.code = 'perm'; throw e; }
    return j;
  },
  /** data/ klasöründeki dosyaların sha'ları: { koleksiyon: sha }. */
  async listing() {
    const r = await this.req('/repos/' + this.auth.repo + '/contents/data');
    if (r.status === 404) return {};
    if (!r.ok) throw Object.assign(new Error('list ' + r.status), { code: 'net' });
    const out = {};
    for (const f of await r.json()) if (f.type === 'file' && f.name.endsWith('.json')) out[f.name.slice(0, -5)] = f.sha;
    return out;
  },
  async readBlob(sha) {
    const r = await this.req('/repos/' + this.auth.repo + '/git/blobs/' + sha);
    if (!r.ok) throw Object.assign(new Error('blob ' + r.status), { code: 'net' });
    const j = await r.json();
    return JSON.parse(b64.dec(j.content));
  },
  /** Dosyayı yazar; sha eskiyse 'conflict' fırlatır. Yeni sha döner. */
  async write(coll, obj, sha) {
    const r = await this.req('/repos/' + this.auth.repo + '/contents/data/' + coll + '.json', {
      method: 'PUT',
      body: JSON.stringify({ message: 'Lifezone: ' + coll, content: b64.enc(JSON.stringify(obj)), ...(sha ? { sha } : {}) }),
    });
    if (r.status === 409 || r.status === 422) throw Object.assign(new Error('conflict'), { code: 'conflict' });
    if (!r.ok) throw Object.assign(new Error('write ' + r.status), { code: 'net' });
    return (await r.json()).content.sha;
  },
};

Object.assign(Store, {
  remote: false,
  shas: {}, // koleksiyon -> sunucudaki dosya sha'sı
  pending: new Map(), // 'koleksiyon/id' -> { c, id, body|null } (henüz GitHub'a gitmemiş yazımlar)
  flushTimer: null,
  cacheTimer: null,
  flushing: false,
  authError: '',

  async initRemote() {
    try { GH.auth = JSON.parse(localStorage.getItem(GH_AUTH) || 'null'); } catch (e) { GH.auth = null; }
    if (!GH.auth || !GH.auth.token) { this.mode = 'auth'; this.emit(); return; }
    this.startRemote();
  },

  async connect(token, repo) {
    const auth = { token: token.trim(), repo: repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '') };
    await GH.check(auth);
    try { localStorage.setItem(GH_AUTH, JSON.stringify(auth)); } catch (e) { /* yok say */ }
    this.authError = '';
    this.startRemote();
  },

  signOut() {
    try { [GH_AUTH, GH_CACHE, GH_QUEUE].forEach((k) => localStorage.removeItem(k)); } catch (e) { /* yok say */ }
    location.reload();
  },

  startRemote() {
    this.remote = true;
    this.mode = 'cloud';
    // Önbellek: açılış anında son bilinen kayıtlar (bağlantısız da açılır).
    let cached = false;
    try {
      const raw = JSON.parse(localStorage.getItem(GH_CACHE) || 'null');
      if (raw && raw.repo === GH.auth.repo) {
        for (const c of COLLECTIONS) for (const o of (raw.data || {})[c] || []) this.data[c].set(o.id, o);
        this.shas = raw.shas || {};
        cached = true;
      }
      const q = JSON.parse(localStorage.getItem(GH_QUEUE) || '[]');
      for (const p of q) this.pending.set(p.c + '/' + p.id, p);
    } catch (e) { /* boş başla */ }
    this.applyPending();
    this.emit();

    window.addEventListener('online', () => this.sync());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.sync(); });
    setInterval(() => { if (!document.hidden) this.sync(); }, 60000);
    const timer = setTimeout(() => {
      if (!this.ready) {
        this.slow = true;
        if (cached) { COLLECTIONS.forEach((c) => this.loaded.add(c)); this.maybeSeed(); }
        this.emit();
      }
    }, 10000);
    this.sync().then(() => clearTimeout(timer));
  },

  /** GitHub'daki değişen dosyaları indirir, sonra bekleyen yazımları gönderir. */
  async sync() {
    if (this.syncing || this.flushing) return;
    this.syncing = true;
    try {
      const remote = await GH.listing();
      let changed = false;
      for (const c of COLLECTIONS) {
        const sha = remote[c] || null;
        if (sha === (this.shas[c] || null) && this.loaded.has(c)) continue;
        const obj = sha ? await GH.readBlob(sha) : {};
        const m = new Map();
        for (const id of Object.keys(obj)) m.set(id, { id, ...obj[id] });
        this.data[c] = m;
        this.shas[c] = sha;
        changed = true;
      }
      this.applyPending();
      const first = !this.ready;
      COLLECTIONS.forEach((c) => this.loaded.add(c));
      this.slow = false; this.error = null;
      if (first) this.maybeSeed();
      if (changed || first) { this.saveCache(); this.emit(); }
    } catch (e) {
      if (e && e.code === 'auth') { this.toAuth('Anahtar geçersiz ya da süresi dolmuş. Yeni anahtar gir.'); return; }
      this.error = e && (e.code || e.message);
      this.slow = true; this.emit();
    } finally { this.syncing = false; }
    this.flush();
  },

  toAuth(msg) {
    this.authError = msg;
    this.mode = 'auth';
    this.emit();
  },

  /** Henüz GitHub'a gitmemiş yerel yazımları ekrandaki veriye uygular. */
  applyPending() {
    for (const p of this.pending.values()) {
      if (!this.data[p.c]) continue;
      if (p.body) this.data[p.c].set(p.id, { id: p.id, ...p.body }); else this.data[p.c].delete(p.id);
    }
  },

  remoteWrite(c, id, body) {
    this.pending.set(c + '/' + id, { c, id, body });
    this.saveQueue();
    this.saveCache();
    clearTimeout(this.flushTimer);
    this.flushTimer = setTimeout(() => this.flush(), 1500);
  },

  saveQueue() {
    try { localStorage.setItem(GH_QUEUE, JSON.stringify([...this.pending.values()])); } catch (e) { /* yok say */ }
  },

  saveCache() {
    clearTimeout(this.cacheTimer);
    this.cacheTimer = setTimeout(() => {
      try {
        const data = {};
        for (const c of COLLECTIONS) data[c] = this.list(c);
        localStorage.setItem(GH_CACHE, JSON.stringify({ repo: GH.auth.repo, shas: this.shas, data }));
      } catch (e) { /* depolama dolu: önbelleksiz devam */ }
    }, 800);
  },

  fileOf(c) {
    const obj = {};
    for (const [id, d] of this.data[c]) { const { id: _x, ...rest } = d; obj[id] = rest; }
    return obj;
  },

  async flush() {
    if (this.flushing || this.syncing || !this.pending.size || !this.remote || !this.ready) return;
    this.flushing = true;
    try {
      const colls = [...new Set([...this.pending.values()].map((p) => p.c))];
      for (const c of colls) {
        const batch = [...this.pending.entries()].filter(([, p]) => p.c === c);
        let tries = 0;
        for (;;) {
          try {
            this.shas[c] = await GH.write(c, this.fileOf(c), this.shas[c]);
            break;
          } catch (e) {
            // Başka cihaz bu arada yazmış: GitHub'dakini al, bizimkileri üstüne uygula, tekrar dene.
            if (e.code !== 'conflict' || ++tries > 3) throw e;
            const remote = await GH.listing();
            const obj = remote[c] ? await GH.readBlob(remote[c]) : {};
            const m = new Map();
            for (const id of Object.keys(obj)) m.set(id, { id, ...obj[id] });
            this.data[c] = m; this.shas[c] = remote[c] || null;
            this.applyPending();
            this.emit();
          }
        }
        for (const [k, p] of batch) if (this.pending.get(k) === p) this.pending.delete(k);
        this.saveQueue();
      }
      this.saveCache();
      this.flushFails = 0;
    } catch (e) {
      if (e && e.code === 'auth') { this.flushing = false; this.toAuth('Anahtar geçersiz ya da süresi dolmuş. Yeni anahtar gir; girilmemiş kayıtların kaybolmaz.'); return; }
      this.flushFails = (this.flushFails || 0) + 1;
      if (navigator.onLine !== false && this.flushFails === 3) toast('Kayıtlar henüz GitHub\'a gitmedi; bağlantı gelince gönderilecek.');
      setTimeout(() => this.flush(), Math.min(60000, 2000 * 2 ** this.flushFails));
    } finally { this.flushing = false; }
    if (this.pending.size && !this.flushFails) this.flush();
  },

  /** Yedekten yükleme: mevcut kayıtların yerine geçer (yedekte olmayanlar silinir). */
  replaceAll(data) {
    for (const c of COLLECTIONS) {
      const incoming = new Map((data[c] || []).filter((o) => o && o.id).map((o) => [String(o.id), o]));
      for (const id of [...this.data[c].keys()]) if (!incoming.has(id)) {
        this.data[c].delete(id);
        if (this.remote) this.pending.set(c + '/' + id, { c, id, body: null });
        else if (this.mode === 'cloud') this.enqueue(c, id, (ref) => ref.delete());
      }
      for (const [id, o] of incoming) {
        const body = JSON.parse(JSON.stringify(o)); delete body.id;
        this.data[c].set(id, { id, ...body });
        if (this.remote) this.pending.set(c + '/' + id, { c, id, body });
        else if (this.mode === 'cloud') this.enqueue(c, id, (ref) => ref.set(body));
      }
    }
    if (this.remote) { this.saveQueue(); this.saveCache(); this.flush(); }
    else if (this.mode !== 'cloud') this.persistLocal();
    this.emit();
  },
});

// ---------- Yedek ----------
const Backup = {
  build() {
    const data = {};
    for (const c of COLLECTIONS) data[c] = Store.list(c);
    const meta = Store.get('meta', 'seed');
    return { app: 'lifezone', format: 1, seed: meta ? meta.v : null, exportedAt: new Date().toISOString(), data };
  },
  counts(data) {
    return { activities: (data.activities || []).length, items: (data.items || []).length, places: (data.places || []).length, money: (data.money || []).length };
  },
  filename() { return 'lifezone-yedek-' + dayKey(new Date()) + '.json'; },

  async download() {
    const text = JSON.stringify(Backup.build());
    const filename = Backup.filename();
    try {
      const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
      if (dl) { await dl.save({ filename, data: new Blob([text], { type: 'application/json' }) }); toast('Yedek hazır.'); return; }
    } catch (e) {
      if (e && e.code === 'declined') return;
      if (e && e.code === 'host_unavailable') { toast('Bu uygulama dosya kaydedemiyor; Safari\'de aç.'); return; }
    }
    const blob = new Blob([text], { type: 'application/json' });
    const file = typeof File === 'function' ? new File([blob], filename, { type: 'application/json' }) : null;
    // iPhone: paylaşım menüsü ("Dosyalar'a Kaydet").
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: filename }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  },

  async parse(file) {
    const obj = JSON.parse(await file.text());
    if (!obj || obj.app !== 'lifezone' || !obj.data) throw new Error('Bu dosya bir Lifezone yedeği değil.');
    return obj;
  },
};

/** Ayarlar › Kayıtlar altındaki yedek düğmeleri. */
function BackupGroup() {
  const pick = (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    Backup.parse(f).then((obj) => {
      const n = Backup.counts(obj.data);
      askConfirm(`Yedek (${obj.exportedAt ? new Date(obj.exportedAt).toLocaleDateString('tr-TR') : 'tarihsiz'}): ${n.activities} aktivite, ${n.items} arşiv öğesi, ${n.places} mekân, ${n.money} gelir-gider. Şu anki kayıtların yerine geçsin mi?`, 'Yedeği yükle', () => {
        Store.replaceAll(obj.data);
        toast('Yedek yüklendi.');
      });
    }).catch((err) => toast(err.message && err.message.startsWith('Bu dosya') ? err.message : 'Dosya okunamadı.'));
  };
  return html`<div class="group" style=${{ marginTop: '12px' }}>
    <button class="row tap" id="backup-dl" onClick=${() => Backup.download()}><span class="badge sm" style=${{ '--c': '#0d9488' }}>⬇️</span><div class="main"><div class="title">Yedeği indir</div><div class="sub">Bütün kayıtlar tek dosyada (JSON)</div></div></button>
    <label class="row tap" style=${{ cursor: 'pointer' }}><span class="badge sm" style=${{ '--c': '#7c3aed' }}>⬆️</span><div class="main"><div class="title">Yedekten yükle</div><div class="sub">Bir yedek dosyası seç; kayıtların yerine geçer</div></div>
      <input type="file" id="backup-up" accept="application/json,.json" style=${{ display: 'none' }} onChange=${pick} /></label>
    ${Store.remote && html`<button class="row tap" id="sign-out" onClick=${() => askConfirm('Bu cihazdaki anahtar ve önbellek silinsin mi? GitHub\'daki kayıtların durur.', 'Çıkış yap', () => Store.signOut())}><span class="badge sm" style=${{ '--c': '#475569' }}>🚪</span><div class="main"><div class="title">Bu cihazda çıkış yap</div><div class="sub">${GH.auth ? GH.auth.repo : ''}</div></div></button>`}
  </div>`;
}

/** Kendi sitesinde anahtar yoksa: GitHub anahtarı girişi (her cihazda bir kez). */
function LoginScreen() {
  const C = window.LZ_CONFIG || {};
  const [token, setToken] = useState('');
  const [repo, setRepo] = useState(() => (GH.auth && GH.auth.repo) || C.dataRepo || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(Store.authError || '');
  const go = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await Store.connect(token, repo); }
    catch (x) { setErr(x.code === 'auth' ? 'Anahtar geçersiz. Kopyalarken eksik kalmış olabilir.' : x.code ? x.message : 'GitHub\'a ulaşılamadı, bağlantını kontrol et.'); setBusy(false); }
  };
  return html`<div class="screen"><div class="wrap" style=${{ maxWidth: '440px', margin: '0 auto', paddingTop: '14vh' }}>
    <h1 style=${{ fontFamily: 'var(--display)', textAlign: 'center' }}>Lifezone</h1>
    <p class="note" style=${{ textAlign: 'center', paddingBottom: '14px' }}>Kayıtların gizli GitHub deponda duruyor. Bu cihazda açmak için anahtarını bir kez yapıştır.</p>
    <form onSubmit=${go}>
      <div class="group">
        <div class="field stack"><label for="li-token">Anahtar (github_pat_…)</label><input class="in" id="li-token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" value=${token} onInput=${(e) => setToken(e.target.value)} /></div>
        <div class="field stack"><label for="li-repo">Veri deposu</label><input class="in" id="li-repo" autocapitalize="off" spellcheck="false" value=${repo} onInput=${(e) => setRepo(e.target.value)} /></div>
      </div>
      ${err && html`<p class="note" style=${{ color: 'var(--danger)' }}>${err}</p>`}
      <div style=${{ marginTop: '16px' }}><button class="btn primary block" disabled=${busy || !token || !repo}>${busy ? 'Bağlanıyor…' : 'Bağlan'}</button></div>
    </form>
  </div></div>`;
}
