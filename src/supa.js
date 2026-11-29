/* Kendi sitesinde (Cloudflare + Supabase) veri deposu, giriş ve yedek (dışa/içe aktarma).
   Artifact sürümünde window.LZ_CONFIG yoktur; o zaman bu dosyadaki bulut kısmı hiç çalışmaz,
   yalnızca yedek işlevleri kullanılır. */

const SUPA_CACHE = 'lifezone.supa.cache.';
const SUPA_QUEUE = 'lifezone.supa.queue.';

Object.assign(Store, {
  sb: null,
  uid: null,
  pending: new Map(), // 'koleksiyon/id' -> { c, id, body|null } (henüz sunucuya gitmemiş yazımlar)
  flushTimer: null,
  cacheTimer: null,
  flushing: false,
  hiddenAt: 0,

  async initSupa() {
    const C = window.LZ_CONFIG;
    this.sb = window.supabase.createClient(C.url, C.key, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'lifezone.auth', detectSessionInUrl: false },
    });
    // Giriş kapısından gelen oturum (tek giriş).
    try {
      const h = JSON.parse(sessionStorage.getItem('lz.handoff') || 'null');
      if (h && h.access_token) { sessionStorage.removeItem('lz.handoff'); await this.sb.auth.setSession(h); }
    } catch (e) { /* yok say */ }
    let session = null;
    try { session = (await this.sb.auth.getSession()).data.session; } catch (e) { session = null; }
    if (!session) {
      // Çevrimdışı ve daha önce giriş yapılmışsa önbellekle aç.
      const last = (() => { try { return localStorage.getItem('lifezone.supa.lastuid'); } catch (e) { return null; } })();
      if (last && navigator.onLine === false) { this.startSupa(last); return; }
      this.mode = 'auth'; this.emit(); return;
    }
    this.startSupa(session.user.id);
  },

  async signIn(email, password) {
    const { data, error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    this.startSupa(data.user.id);
  },

  async signOut() {
    try { await this.sb.auth.signOut(); } catch (e) { /* yok say */ }
    try { localStorage.removeItem(SUPA_CACHE + this.uid); localStorage.removeItem('lifezone.supa.lastuid'); } catch (e) { /* yok say */ }
    location.href = '/logout';
  },

  startSupa(uid) {
    this.uid = uid;
    this.mode = 'cloud';
    try { localStorage.setItem('lifezone.supa.lastuid', uid); } catch (e) { /* yok say */ }
    // Önbellek: açılış anında son bilinen kayıtlar.
    let cached = false;
    try {
      const raw = JSON.parse(localStorage.getItem(SUPA_CACHE + uid) || 'null');
      if (raw) { for (const c of COLLECTIONS) for (const o of raw[c] || []) this.data[c].set(o.id, o); cached = true; }
      const q = JSON.parse(localStorage.getItem(SUPA_QUEUE + uid) || '[]');
      for (const p of q) this.pending.set(p.c + '/' + p.id, p);
    } catch (e) { /* boş başla */ }
    this.applyPending();
    this.cachedStart = cached;
    this.emit();

    this.sb.channel('lifezone-docs')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, (ev) => this.onRemote(ev))
      .subscribe();
    window.addEventListener('online', () => { this.flush(); if (!this.ready) this.fetchAll(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.hiddenAt = Date.now(); return; }
      // iPhone'da uygulama arka plandan dönünce: kaçan değişiklikleri al.
      if (this.hiddenAt && Date.now() - this.hiddenAt > 60e3) this.fetchAll();
      this.flush();
    });
    const timer = setTimeout(() => {
      if (!this.ready) {
        this.slow = true;
        // Bağlantı yok ama önbellek var: önbellekle çalış, bağlantı gelince eşitlenir.
        if (cached) { COLLECTIONS.forEach((c) => this.loaded.add(c)); this.maybeSeed(); }
        this.emit();
      }
    }, 10000);
    this.fetchAll().then(() => clearTimeout(timer));
    this.flush();
  },

  async fetchAll() {
    if (this.fetching) return;
    this.fetching = true;
    try {
      const rows = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await this.sb.from('docs').select('coll,id,body').order('coll').order('id').range(from, from + 999);
        if (error) throw error;
        rows.push(...data);
        if (data.length < 1000) break;
      }
      const next = Object.fromEntries(COLLECTIONS.map((c) => [c, new Map()]));
      for (const r of rows) if (next[r.coll]) next[r.coll].set(r.id, { id: r.id, ...r.body });
      this.data = next;
      this.applyPending();
      COLLECTIONS.forEach((c) => this.loaded.add(c));
      this.slow = false; this.error = null;
      this.maybeSeed();
      this.saveCache();
      this.emit();
    } catch (e) {
      this.error = e && (e.code || e.message);
      this.slow = true; this.emit();
      setTimeout(() => this.fetchAll(), 15000);
    } finally { this.fetching = false; }
  },

  /** Sunucuya gitmemiş yerel yazımları ekrandaki veriye uygular. */
  applyPending() {
    for (const p of this.pending.values()) {
      if (!this.data[p.c]) continue;
      if (p.body) this.data[p.c].set(p.id, { id: p.id, ...p.body }); else this.data[p.c].delete(p.id);
    }
  },

  onRemote(ev) {
    const row = ev.eventType === 'DELETE' ? ev.old : ev.new;
    if (!row || !row.coll || !this.data[row.coll]) return;
    if (this.pending.has(row.coll + '/' + row.id)) return; // yereldeki daha yeni
    if (ev.eventType === 'DELETE') this.data[row.coll].delete(row.id);
    else this.data[row.coll].set(row.id, { id: row.id, ...row.body });
    this.saveCache();
    this.emit();
  },

  supaWrite(c, id, body) {
    this.pending.set(c + '/' + id, { c, id, body });
    this.saveQueue();
    this.saveCache();
    clearTimeout(this.flushTimer);
    this.flushTimer = setTimeout(() => this.flush(), 250);
  },

  saveQueue() {
    try { localStorage.setItem(SUPA_QUEUE + this.uid, JSON.stringify([...this.pending.values()])); } catch (e) { /* yok say */ }
  },

  saveCache() {
    clearTimeout(this.cacheTimer);
    this.cacheTimer = setTimeout(() => {
      try {
        const out = {};
        for (const c of COLLECTIONS) out[c] = this.list(c);
        localStorage.setItem(SUPA_CACHE + this.uid, JSON.stringify(out));
      } catch (e) { /* depolama dolu: önbelleksiz devam */ }
    }, 800);
  },

  async flush() {
    if (this.flushing || !this.pending.size || !this.sb) return;
    this.flushing = true;
    const batch = [...this.pending.entries()].slice(0, 500);
    try {
      const ups = batch.filter(([, p]) => p.body).map(([, p]) => ({ coll: p.c, id: p.id, body: p.body, updated_at: new Date().toISOString() }));
      if (ups.length) {
        const { error } = await this.sb.from('docs').upsert(ups, { onConflict: 'user_id,coll,id' });
        if (error) throw error;
      }
      const dels = {};
      for (const [, p] of batch) if (!p.body) (dels[p.c] = dels[p.c] || []).push(p.id);
      for (const c of Object.keys(dels)) {
        const { error } = await this.sb.from('docs').delete().eq('coll', c).in('id', dels[c]);
        if (error) throw error;
      }
      // Bu arada aynı belgeye yeni yazım geldiyse onu kuyrukta bırak.
      for (const [k, p] of batch) if (this.pending.get(k) === p) this.pending.delete(k);
      this.saveQueue();
      this.flushFails = 0;
    } catch (e) {
      this.flushFails = (this.flushFails || 0) + 1;
      if (navigator.onLine !== false && this.flushFails === 3) toast('Kayıtlar henüz buluta gitmedi; bağlantı gelince gönderilecek.');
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
        if (this.sb) this.pending.set(c + '/' + id, { c, id, body: null });
        else if (this.mode === 'cloud') this.enqueue(c, id, (ref) => ref.delete());
      }
      for (const [id, o] of incoming) {
        const body = JSON.parse(JSON.stringify(o)); delete body.id;
        this.data[c].set(id, { id, ...body });
        if (this.sb) this.pending.set(c + '/' + id, { c, id, body });
        else if (this.mode === 'cloud') this.enqueue(c, id, (ref) => ref.set(body));
      }
    }
    if (this.sb) { this.saveQueue(); this.saveCache(); this.flush(); }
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
    ${Store.sb && html`<button class="row tap" id="sign-out" onClick=${() => askConfirm('Bu cihazda oturum kapansın mı?', 'Çıkış yap', () => Store.signOut())}><span class="badge sm" style=${{ '--c': '#475569' }}>🚪</span><div class="main"><div class="title">Çıkış yap</div></div></button>`}
  </div>`;
}

/** Kendi sitesinde oturum yoksa giriş ekranı. */
function LoginScreen() {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await Store.signIn(email.trim(), pw); }
    catch (x) { setErr(x && /invalid/i.test(x.message || '') ? 'E-posta ya da şifre yanlış.' : 'Giriş yapılamadı, bağlantını kontrol et.'); setBusy(false); }
  };
  return html`<div class="screen"><div class="wrap" style=${{ maxWidth: '420px', margin: '0 auto', paddingTop: '18vh' }}>
    <h1 style=${{ fontFamily: 'var(--display)', textAlign: 'center' }}>Lifezone</h1>
    <form onSubmit=${go}>
      <div class="group">
        <div class="field"><span class="lbl">E-posta</span><input class="in" id="li-email" type="email" autocomplete="username" value=${email} onInput=${(e) => setEmail(e.target.value)} /></div>
        <div class="field"><span class="lbl">Şifre</span><input class="in" id="li-pw" type="password" autocomplete="current-password" value=${pw} onInput=${(e) => setPw(e.target.value)} /></div>
      </div>
      ${err && html`<p class="note" style=${{ color: 'var(--danger)' }}>${err}</p>`}
      <div style=${{ marginTop: '16px' }}><button class="btn primary block" disabled=${busy || !email || !pw}>${busy ? 'Giriliyor…' : 'Giriş yap'}</button></div>
    </form>
  </div></div>`;
}
