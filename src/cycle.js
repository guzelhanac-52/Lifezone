// ---------- Eşimin adet döngüsü ----------
// Arşiv › Cinsel › Eşimin adet döngüsü. Kayıtlar ayrı 'cycles' koleksiyonunda: { start: 'YYYY-AA-GG', end: 'YYYY-AA-GG' | null }.
// Ahmet'in Akış'ına, takvimine, haritasına HİÇBİR ŞEY düşmez. Ayarlar meta/cycle: { len, dur, next } (next: elle kaydırılan sonraki adet).
// Gebelik riski yumurtlamaya göre (yumurtlama ≈ sonraki adetten 14 gün önce). Takvim yöntemi kesin değildir; "Yok" otomatik verilmez.
const RISKS = ['Çok yüksek', 'Yüksek', 'Orta', 'Düşük', 'Çok düşük', 'Yok'];
const RISK_CLS = { 'Çok yüksek': 'r5', 'Yüksek': 'r4', 'Orta': 'r3', 'Düşük': 'r2', 'Çok düşük': 'r1', 'Yok': 'r0' };
const dn = (k) => { const [y, m, d] = String(k).split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
const kd = (n) => { const d = new Date(n * 86400000); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`; };
const dnOf = (t) => dn(dayKey(t));
const kDate = (k) => new Date(k + 'T12:00:00');

const Cycle = {
  settings() { const s = Store.get('meta', 'cycle') || {}; return { len: s.len > 0 ? s.len : 28, dur: s.dur > 0 ? s.dur : 5, next: s.next || null }; },
  setSettings(patch) { const cur = Store.get('meta', 'cycle') || { id: 'cycle' }; Store.save('meta', { ...cur, id: 'cycle', ...patch }); },
  periods() { return Store.list('cycles').filter((p) => p.start).sort((a, b) => (a.start < b.start ? -1 : 1)); },

  /** Bütün hesap: ortalamalar, tahminler. */
  model() {
    const st = this.settings();
    const ps = this.periods();
    const starts = ps.map((p) => dn(p.start));
    const lensAll = [];
    for (let i = 1; i < starts.length; i++) { const g = starts[i] - starts[i - 1]; if (g >= 15 && g <= 90) lensAll.push(g); }
    const lens = lensAll.slice(-12);
    const durs = ps.filter((p) => p.end && dn(p.end) >= dn(p.start)).map((p) => dn(p.end) - dn(p.start) + 1).filter((d) => d <= 15).slice(-12);
    const mean = (l) => Math.round(l.reduce((s, x) => s + x, 0) / l.length);
    const avgLen = lens.length ? mean(lens) : st.len, avgDur = durs.length ? mean(durs) : st.dur;
    const recent = lens.slice(-6);
    const minLen = recent.length ? Math.min(...recent) : avgLen, maxLen = recent.length ? Math.max(...recent) : avgLen;
    const lastN = starts.length ? starts[starts.length - 1] : null;
    const override = st.next && lastN !== null && dn(st.next) > lastN + 10 ? dn(st.next) : null;
    const nextN = lastN === null ? null : override || lastN + avgLen;
    return { st, ps, starts, lens, lensAll, durs, avgLen, avgDur, minLen, maxLen, lastN, nextN, override, irregular: recent.length >= 2 && maxLen - minLen > 7 };
  },

  /** Yumurtlamaya (o) göre gün d'nin riski; adet günlerinde (s..s+dur-1) Düşük. */
  level(d, N, S, dur) {
    if (S !== null && d >= S && d < S + dur) return 'Düşük';
    const x = d - (N - 14);
    if (x >= -2 && x <= 0) return 'Çok yüksek';
    if ((x >= -5 && x <= -3) || x === 1) return 'Yüksek';
    if ((x >= -7 && x <= -6) || x === 2) return 'Orta';
    if (x < -7 || x <= 4) return 'Düşük';
    return 'Çok düşük';
  },
  worst(a, b) { return RISKS.indexOf(a) <= RISKS.indexOf(b) ? a : b; },

  /** Gün numarası n için bilgi: adet (gerçek/tahmin), risk, yumurtlama günü. Bilgi yoksa risk null. */
  info(n, m = this.model()) {
    if (m.lastN === null) return { risk: null };
    // Gerçek adet günü mü?
    for (const p of m.ps) {
      const s = dn(p.start), e = p.end ? dn(p.end) : s + m.avgDur - 1;
      if (n >= s && n <= Math.max(e, s)) return { period: 'real', risk: 'Düşük', p };
    }
    const nextReal = m.starts.find((s) => s > n);
    if (nextReal !== undefined) {
      const prevReal = [...m.starts].reverse().find((s) => s <= n);
      if (prevReal === undefined && nextReal - n > 45) return { risk: null };
      if (prevReal !== undefined && nextReal - prevReal > 60) return { risk: null }; // arada kayıt eksik
      return { risk: this.level(n, nextReal, prevReal === undefined ? null : prevReal, m.avgDur), ovu: n === nextReal - 14 };
    }
    // Son kayıttan sonrası: tahmin. Düzensizse olası en erken–en geç başlangıçların en riskli olanı alınır.
    let S = m.lastN, P = m.nextN, k = 0;
    while (P <= n) { S = P; P += m.avgLen; k++; }
    if (k > 1) return { risk: null }; // iki döngüdür kayıt yok: tahmin güvenilmez
    if (k === 1 && n < S + m.avgDur) return { period: 'pred', risk: 'Düşük' };
    const a = k === 0 && m.override ? 0 : Math.min(10, m.avgLen - m.minLen), b = k === 0 && m.override ? 0 : Math.min(10, m.maxLen - m.avgLen);
    let r = null;
    for (let N = P - a; N <= P + b; N++) r = r ? this.worst(r, this.level(n, N, S, m.avgDur)) : this.level(n, N, S, m.avgDur);
    return { risk: r, ovu: n === P - 14, predStart: P };
  },
  /** Tahmini adet günleri (takvim için): son kayıttan sonraki iki döngü. */
  predDays(m = this.model()) {
    const set = new Set();
    if (m.nextN === null) return set;
    for (let i = 0; i < 2; i++) for (let j = 0; j < m.avgDur; j++) set.add(m.nextN + i * m.avgLen + j);
    return set;
  },
  riskAt(t) { return this.info(dnOf(t)).risk; },
  has() { return Store.list('cycles').length > 0; },
};

/** Gebelik riski Çok yüksek ya da Yüksek olan gün (adet takviminden hesaplanır, kayda yazılmaz). */
const isRisky = (a) => { const r = Cycle.riskAt(a.start); return r === 'Çok yüksek' || r === 'Yüksek'; };
const dShortK = (k) => { const d = kDate(k); return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`; };
const dLongK = (k) => F.shortDate(kDate(k));

function CycleScreen() {
  useStore();
  const m = Cycle.model();
  const today = dnOf(Date.now());
  const [mon, setMon] = useState(() => startOfMonth(new Date()));
  const [sel, setSel] = useState(null);
  const pred = Cycle.predDays(m);
  const loveDays = new Set(Store.list('activities').filter((a) => a.typeId === 'intimacy' && !a.approx).map((a) => dnOf(a.start)));
  const first = startOfMonth(mon), lead = (first.getDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = new Date(first); d.getMonth() === first.getMonth(); d = addDays(d, 1)) cells.push(new Date(d));
  const shift = (n) => { setMon(addMonths(mon, n)); setSel(null); };

  // Seçili gün için işlemler.
  const selInfo = sel !== null ? Cycle.info(sel, m) : null;
  const inP = selInfo && selInfo.period === 'real' ? selInfo.p : null;
  const openBefore = sel !== null && !inP ? [...m.ps].reverse().find((p) => dn(p.start) < sel && sel - dn(p.start) <= 15 && (!p.end || dn(p.end) < sel)) : null;
  const blockedBy = openBefore && m.ps.some((p) => dn(p.start) > dn(openBefore.start) && dn(p.start) <= sel);
  const startHere = () => { Store.save('cycles', { start: kd(sel), end: null }); if (m.st.next) Cycle.setSettings({ next: null }); toast('Adet başlangıcı eklendi.'); };
  const endHere = (p) => { Store.save('cycles', { ...p, end: kd(sel) }); toast('Adet bitişi eklendi.'); };
  const moveStart = (p) => { Store.save('cycles', { ...p, start: kd(sel), end: p.end && dn(p.end) < sel ? null : p.end }); };
  const remove = (p) => { Store.remove('cycles', p.id); setSel(null); toast('Adet kaydı silindi.'); };
  const setNext = () => { Cycle.setSettings({ next: kd(sel) }); toast('Sonraki adet ' + dShortK(kd(sel)) + ' olarak ayarlandı.'); };

  const nextK = m.nextN !== null ? kd(m.nextN) : null;
  const ovuK = m.nextN !== null ? kd(m.nextN - 14) : null;
  const todayRisk = Cycle.info(today, m).risk;
  const history = [...m.ps].reverse();
  const legend = [['real', 'Adet'], ['pred', 'Tahmini adet'], ['r5', 'Risk çok yüksek'], ['r4', 'Yüksek'], ['r3', 'Orta']];
  return html`<${Sheet} title="🌸 Eşimin adet döngüsü" left=${html`<${Back} />`}>
    <p class="note" style=${{ marginTop: '4px' }}>Burası sadece burada görünür; Akış'ına, takvimine ve haritana düşmez. Bir güne dokun, "Adet başladı" ya da "Bitti" de.</p>
    <div class="cal cyc" id="cyc-cal">
      <div class="cal-h">
        <button class="iconbtn" aria-label="Önceki ay" onClick=${() => shift(-1)}><${Icon} name="back" size=${16} /></button>
        <h2>${F.monthTitle(first)}</h2>
        <button class="iconbtn" aria-label="Sonraki ay" onClick=${() => shift(1)}><${Icon} name="right" size=${16} /></button>
      </div>
      <div class="cal-g">
        ${['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map((w) => html`<div class="wd">${w}</div>`)}
        ${cells.map((d) => {
          if (!d) return html`<div></div>`;
          const n = dnOf(d), inf = Cycle.info(n, m);
          const cls = inf.period === 'real' ? 'real' : pred.has(n) || inf.period === 'pred' ? 'pred' : inf.risk && inf.risk !== 'Düşük' && inf.risk !== 'Çok düşük' ? RISK_CLS[inf.risk] : '';
          return html`<button class=${'day cd ' + cls + (n === today ? ' today' : '') + (n === sel ? ' sel' : '')} data-k=${kd(n)} onClick=${() => setSel(n === sel ? null : n)}
            aria-label=${F.dayTitle(d) + (inf.period === 'real' ? ', adet' : '') + (inf.risk ? ', risk ' + inf.risk : '')}>
            <b>${d.getDate()}</b><span class="mk">${inf.ovu ? '●' : ''}${loveDays.has(n) ? '❤' : ''}</span></button>`;
        })}
      </div>
      <div class="cyc-leg">${legend.map(([c, l]) => html`<span><i class=${'sw ' + c}></i>${l}</span>`)}<span><b class="ovu">●</b>Yumurtlama</span><span>❤ Birliktelik</span></div>
    </div>

    ${sel !== null && html`<div class="group" id="cyc-act" style=${{ marginTop: '10px' }}>
      <div class="row"><div class="main"><div class="title">${F.dayTitle(kDate(kd(sel)))}</div>
        <div class="sub">${inP ? 'Adet günü' : selInfo.period === 'pred' || pred.has(sel) ? 'Tahmini adet günü' : selInfo.risk ? 'Gebelik riski: ' + selInfo.risk : 'Bilgi yok'}</div></div></div>
      ${inP ? html`
        ${dn(inP.start) !== sel && html`<button class="row tap" id="cyc-end" onClick=${() => endHere(inP)}><div class="main"><div class="title">Adet bu gün bitti</div></div></button>`}
        ${dn(inP.start) !== sel && html`<button class="row tap" id="cyc-move" onClick=${() => moveStart(inP)}><div class="main"><div class="title">Adet bu gün başladı</div><div class="sub">Başlangıcı ${dShortK(inP.start)} yerine bu güne al</div></div></button>`}
        <button class="row tap" id="cyc-del" onClick=${() => remove(inP)}><div class="main"><div class="title expense">Bu adet kaydını sil</div><div class="sub">${dShortK(inP.start)}${inP.end ? ' – ' + dShortK(inP.end) : ''}</div></div></button>`
      : html`
        ${sel <= today && html`<button class="row tap" id="cyc-start" onClick=${startHere}><div class="main"><div class="title">Adet başladı</div></div></button>`}
        ${sel <= today && openBefore && !blockedBy && html`<button class="row tap" id="cyc-end" onClick=${() => endHere(openBefore)}><div class="main"><div class="title">Adet bitti</div><div class="sub">${dShortK(openBefore.start)} başlayan adet</div></div></button>`}
        ${sel > today && m.lastN !== null && sel > m.lastN + 10 && html`<button class="row tap" id="cyc-next" onClick=${setNext}><div class="main"><div class="title">Sonraki adet bu gün başlar</div><div class="sub">Tahmini bu güne kaydır (düzensizlik için)</div></div></button>`}
        ${sel > today && m.lastN === null && html`<div class="row muted">Önce geçmiş bir adet başlangıcı gir.</div>`}`}
    </div>`}

    <div style=${{ marginTop: '10px' }}><button class="btn primary block" id="cyc-add" onClick=${() => Nav.push(PeriodEditor, {})}>+ Adet ekle (başlangıç ve bitiş tarihi)</button></div>

    <div class="section-h">İstatistik</div>
    ${m.lastN === null ? html`<${Empty} title="Henüz adet kaydı yok">Takvimde adetin başladığı güne dokunup "Adet başladı" de. Kayıt yokken döngü ${m.st.len} gün sayılır.<//>` : html`
    <div class="tiles two" id="cyc-stats">
      <${Tile} k="Ortalama döngü" v=${html`${m.avgLen} gün ${!m.lens.length ? html`<small class="muted">varsayılan</small>` : ''}`} />
      <${Tile} k="Ortalama adet süresi" v=${html`${m.avgDur} gün ${!m.durs.length ? html`<small class="muted">varsayılan</small>` : ''}`} />
      <${Tile} k="En kısa döngü" v=${m.lensAll.length ? Math.min(...m.lensAll) + ' gün' : '–'} />
      <${Tile} k="En uzun döngü" v=${m.lensAll.length ? Math.max(...m.lensAll) + ' gün' : '–'} />
      <${Tile} k="Sonraki adet" v=${nextK ? html`${dShortK(nextK)} <small class="muted">${untilText(kDate(nextK))}</small>` : '–'} />
      <${Tile} k="Tahmini yumurtlama" v=${ovuK ? dShortK(ovuK) : '–'} />
      <${Tile} k="Bugün gebelik riski" v=${todayRisk || '–'} />
      <${Tile} k="Kayıtlı döngü" v=${m.lensAll.length + ' döngü'} />
    </div>
    ${m.override && html`<div class="group" style=${{ marginTop: '10px' }}><div class="row"><div class="main"><div class="title">Sonraki adeti elle ${dShortK(kd(m.override))} yaptın</div><div class="sub">Hesaplanan: ${dShortK(kd(m.lastN + m.avgLen))}</div></div>
      <button class="linkbtn" id="cyc-reset" onClick=${() => Cycle.setSettings({ next: null })}>Sıfırla</button></div></div>`}
    ${m.irregular && html`<p class="note">Döngü düzensiz (son döngüler ${m.minLen}–${m.maxLen} gün). Bu yüzden riskli günler daha geniş gösterilir.</p>`}
    <p class="note">Takvim yöntemi kesin değildir; risk hiçbir gün sıfır sayılmaz. Yumurtlama sonraki adetten yaklaşık 14 gün önce kabul edilir.</p>`}

    <div class="section-h">Kayıt azken kullanılacak</div>
    <div class="group">
      <div class="field"><label for="cyc-len">Döngü uzunluğu</label><div class="ctl"><${NumInput} id="cyc-len" value=${m.st.len} onChange=${(v) => v >= 15 && v <= 60 && Cycle.setSettings({ len: Math.round(v) })} /><span class="unit">gün</span></div></div>
      <div class="field"><label for="cyc-dur">Adet süresi</label><div class="ctl"><${NumInput} id="cyc-dur" value=${m.st.dur} onChange=${(v) => v >= 1 && v <= 15 && Cycle.setSettings({ dur: Math.round(v) })} /><span class="unit">gün</span></div></div>
    </div>

    ${history.length > 0 && html`<div class="section-h"><span>Geçmiş adetler <small class="muted">dokun: düzenle</small></span><span class="right muted">${history.length}</span></div>
      <div class="group" id="cyc-hist">${history.map((p) => {
        const i = m.ps.indexOf(p), nx = m.ps[i + 1];
        const len = nx ? dn(nx.start) - dn(p.start) : null;
        return html`<button class="row tap" onClick=${() => Nav.push(PeriodEditor, { id: p.id })}>
          <span class="badge sm" style=${{ '--c': '#dc2626' }}>🩸</span>
          <div class="main"><div class="title">${dLongK(p.start)}${p.end ? ' – ' + dShortK(p.end) : ''}</div>
          <div class="sub">${[p.end ? dn(p.end) - dn(p.start) + 1 + ' gün sürdü' : 'Bitişi girilmedi', len ? 'döngü ' + len + ' gün' : 'şu anki döngü'].join(' · ')}</div></div>
          <span class="chev"><${Icon} name="right" size=${18} /></span></button>`;
      })}</div>`}
  <//>`;
}

/** Arşiv › Cinsel'in başındaki giriş satırı. */
function CycleEntry() {
  useStore();
  const m = Cycle.model();
  return html`<div class="group" style=${{ marginTop: '12px' }}><button class="row tap" id="cyc-open" onClick=${() => Nav.push(CycleScreen)}>
    <span class="badge sm" style=${{ '--c': '#e11d48' }}>🌸</span>
    <div class="main"><div class="title">Eşimin adet döngüsü</div>
    <div class="sub">${m.nextN !== null ? 'Sonraki adet ' + dShortK(kd(m.nextN)) + ' · bugün risk: ' + (Cycle.info(dnOf(Date.now()), m).risk || '–') : 'Takvim, ortalama döngü, gebelik riski'}</div></div>
    <span class="chev"><${Icon} name="right" size=${18} /></span></button></div>`;
}

/** Bir adet: başlangıç ve bitiş tarihi (süre her seferinde farklı olabilir). */
function PeriodEditor({ id }) {
  useStore();
  const ex = id ? Store.get('cycles', id) : null;
  const [st, setSt] = useState(ex ? ex.start : dayKey(new Date()));
  const [en, setEn] = useState(ex ? ex.end || '' : '');
  const bad = !st || (en && en < st) || st > dayKey(new Date());
  const len = st && en && en >= st ? dn(en) - dn(st) + 1 : null;
  const save = () => {
    if (bad) return;
    Store.save('cycles', { ...(ex || {}), start: st, end: en || null });
    if (!ex) { const s = Cycle.settings(); if (s.next) Cycle.setSettings({ next: null }); }
    Nav.pop(); toast('Kaydedildi');
  };
  const del = () => askConfirm('Bu adet kaydı silinsin mi?', 'Sil', () => { Nav.pop(); Store.remove('cycles', id); toast('Silindi'); });
  return html`<${Sheet} title=${ex ? 'Adeti düzenle' : 'Adet ekle'} left=${html`<${Back} />`} right=${html`<button class="linkbtn" id="per-save" disabled=${bad} onClick=${save}>Kaydet</button>`}>
    <div class="group" style=${{ marginTop: '12px' }}>
      <div class="field"><label for="per-start">Başlangıç</label><div class="ctl"><input class="in" type="date" id="per-start" value=${st} max=${dayKey(new Date())} onChange=${(e) => setSt(e.target.value)} /></div></div>
      <div class="field"><label for="per-end">Bitiş</label><div class="ctl"><input class="in" type="date" id="per-end" value=${en} min=${st} onChange=${(e) => setEn(e.target.value)} /></div></div>
      ${en && html`<div class="field"><span class="lbl"></span><div class="ctl"><button class="linkbtn" id="per-noend" onClick=${() => setEn('')}>Henüz bitmedi</button></div></div>`}
    </div>
    <p class="note" id="per-len">${en && en < st ? 'Bitiş, başlangıçtan önce olamaz.' : st > dayKey(new Date()) ? 'Başlangıç ileri bir tarih olamaz; tahmini kaydırmak için takvimde güne dokun.' : len ? len + ' gün sürdü.' : 'Bitişi bilmiyorsan boş bırak; sonra eklersin. Süre her adette farklı olabilir.'}</p>
    <button class="btn primary block" onClick=${save} disabled=${bad}>Kaydet</button>
    ${ex && html`<div style=${{ marginTop: '10px' }}><button class="btn block danger" id="per-del" onClick=${del}>Bu adet kaydını sil</button></div>`}
  <//>`;
}
