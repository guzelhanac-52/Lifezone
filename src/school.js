/* v0.81 (Ahmet): Arşiv › Eğitim.
   1) Okul geçmişim: ilkokul, lise, üniversite, dershane, dil kursu… ders ders değil, dönem olarak (yıl).
      Ayrı 'schools' koleksiyonu: { level, name, city, from, to, status, dept, grade, prep, lang, langLevel, cert, note }.
      Akış'a, takvime, haritaya DÜŞMEZ.
   2) Kurslar ve eğitimler: Eğitim türü kayıtları (ders ders), EduStats. */

const SCHOOL_LEVELS = [['Anaokulu', '🧸'], ['İlkokul', '🎒'], ['Ortaokul', '📘'], ['Lise', '🏫'], ['Önlisans', '🎓'], ['Lisans', '🎓'], ['Yüksek lisans', '🎓'], ['Doktora', '🎓'], ['Dershane', '📝'], ['Dil kursu', '🗣️'], ['Kurs', '📚']];
const SCHOOL_EMOJI = Object.fromEntries(SCHOOL_LEVELS);
const SCHOOL_ORDER = Object.fromEntries(SCHOOL_LEVELS.map((x, i) => [x[0], i]));
const SCHOOL_REAL = new Set(['Anaokulu', 'İlkokul', 'Ortaokul', 'Lise', 'Önlisans', 'Lisans', 'Yüksek lisans', 'Doktora']);
const SCHOOL_UNI = new Set(['Önlisans', 'Lisans', 'Yüksek lisans', 'Doktora']);
const PREP_EXAMS = ['KPSS', 'YKS', 'LGS', 'ALES', 'YDS', 'DGS'];
const LANGS = ['İngilizce', 'Almanca', 'Arapça', 'Fransızca', 'İspanyolca', 'Rusça'];
const LANG_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const SCHOOL_STATUS = { done: 'Bitti', quit: 'Yarıda bıraktım', ongoing: 'Devam ediyor' };
const schoolStatusLabel = (s) => (s.status === 'done' && SCHOOL_REAL.has(s.level) ? 'Mezun oldum' : SCHOOL_STATUS[s.status] || '');

const Schools = {
  list() {
    return Store.list('schools').filter((s) => s.level || s.name).sort((a, b) => ((a.from || 9999) - (b.from || 9999)) || ((SCHOOL_ORDER[a.level] ?? 99) - (SCHOOL_ORDER[b.level] ?? 99)));
  },
  years(s) { return s.from ? s.from + '–' + (s.status === 'ongoing' || !s.to ? (s.status === 'ongoing' ? '…' : '?') : s.to) : (s.to ? '?–' + s.to : 'yıl yok'); },
  /** Seviyeye göre bilgi satırı (bölüm, hazırlık, dil…) */
  info(s) {
    return [s.dept, s.prep && s.prep + ' hazırlık', s.lang && [s.lang, s.langLevel].filter(Boolean).join(' '), s.grade && 'Not: ' + s.grade, s.cert === 'Var' && '📜 Sertifika'].filter(Boolean).join(' · ');
  },
};

function SchoolHistory() {
  useStore();
  const l = Schools.list();
  const add = () => Nav.push(SchoolEditor, {});
  const yrs = l.filter((s) => SCHOOL_REAL.has(s.level) && s.from).reduce((t, s) => t + Math.max(0, (s.status === 'ongoing' || !s.to ? new Date().getFullYear() : s.to) - s.from), 0);
  return html`<div id="sch-hist">
    <div class="section-h"><span>Eğitim hayatım</span>${l.length > 0 && html`<span class="right muted">${yrs ? yrs + ' yıl okul' : l.length + ' kayıt'}</span>`}</div>
    ${l.length ? html`<div class="group sch-line" id="sch-list">${l.map((s) => html`<button class="row tap sch-row" data-lv=${s.level} onClick=${() => Nav.push(SchoolEditor, { id: s.id })}>
        <div class="sch-yr num">${Schools.years(s)}</div>
        <span class="badge sm" style=${{ '--c': SCHOOL_UNI.has(s.level) ? '#7c3aed' : SCHOOL_REAL.has(s.level) ? '#2563eb' : '#0d9488' }}>${SCHOOL_EMOJI[s.level] || '🎓'}</span>
        <div class="main"><div class="title">${s.level || 'Eğitim'}${s.name ? ' · ' + s.name : ''}</div>
          <div class="sub">${[s.city, Schools.info(s), schoolStatusLabel(s)].filter(Boolean).join(' · ')}</div></div>
        <span class="chev"><${Icon} name="right" size=${18} /></span></button>`)}</div>`
    : html`<p class="note">İlkokuldan bugüne okullarını, dershaneyi ve dil kursunu buraya ekle. Ders ders değil, yıl olarak girilir; Akış'a ve takvime düşmez.</p>`}
    <button class="btn block" id="sch-add" style=${{ marginTop: '8px' }} onClick=${add}>+ Okul / dershane / kurs ekle</button>
  </div>`;
}

function SchoolEditor({ id }) {
  useStore();
  const ex = id ? Store.get('schools', id) : null;
  const [v, setV] = useState(() => ex ? { ...ex } : { level: '', status: 'done' });
  const set = (k, x) => setV((o) => ({ ...o, [k]: x }));
  const lv = v.level;
  const nowY = new Date().getFullYear();
  const yr = (x) => { const n = parseInt(x, 10); return n > 1900 && n <= nowY + 10 ? n : null; };
  const bad = !lv || (v.from && v.to && v.to < v.from);
  const save = () => {
    if (bad) return;
    const o = { ...v, name: (v.name || '').trim(), city: (v.city || '').trim(), from: yr(v.from), to: v.status === 'ongoing' ? null : yr(v.to) };
    if (!SCHOOL_REAL.has(lv) || !(lv === 'Lise' || SCHOOL_UNI.has(lv))) delete o.dept;
    if (lv !== 'Dershane') delete o.prep;
    if (lv !== 'Dil kursu') { delete o.lang; delete o.langLevel; }
    if (!(lv === 'Dil kursu' || lv === 'Kurs')) delete o.cert;
    Store.save('schools', o); Nav.pop(); toast('Kaydedildi');
  };
  const del = () => askConfirm('Bu kayıt silinsin mi?', 'Sil', () => { Nav.pop(); Store.remove('schools', id); toast('Silindi'); });
  const seen = (k) => [...new Set(Store.list('schools').map((s) => (s[k] || '').trim()).filter(Boolean))];
  const txt = (k, label, ph, sugg) => html`<div class="field"><label for=${'sch-' + k}>${label}</label><div class="ctl">
    <input class="in" id=${'sch-' + k} list=${sugg ? 'sch-' + k + '-dl' : null} value=${v[k] || ''} placeholder=${ph || ''} autocomplete="off" onInput=${(e) => set(k, e.target.value)} />
    ${sugg && html`<datalist id=${'sch-' + k + '-dl'}>${[...new Set([...sugg, ...seen(k)])].map((o) => html`<option value=${o} />`)}</datalist>`}</div></div>`;
  const nm = SCHOOL_REAL.has(lv) ? 'Okul adı' : lv === 'Dershane' ? 'Dershane adı' : 'Kurs adı';
  return html`<${Sheet} title=${ex ? 'Düzenle' : 'Okul / dönem ekle'} left=${html`<${Back} />`} right=${html`<button class="linkbtn" id="sch-save" disabled=${bad} onClick=${save}>Kaydet</button>`}>
    <div class="section-h">Kademe</div>
    <div class="chips" id="sch-level" style=${{ flexWrap: 'wrap' }}>${SCHOOL_LEVELS.map(([l, e]) => html`<button type="button" class=${'chip' + (lv === l ? ' on' : '')} onClick=${() => set('level', l)}>${e} ${l}</button>`)}</div>
    ${lv && html`<div class="group" style=${{ marginTop: '12px' }}>
      ${txt('name', nm, lv === 'Dershane' ? 'ör. … Dershanesi' : '')}
      ${txt('city', 'Şehir', '', seen('city'))}
      ${(lv === 'Lise' || SCHOOL_UNI.has(lv)) && txt('dept', lv === 'Lise' ? 'Alan / bölüm' : 'Bölüm', lv === 'Lise' ? 'ör. Sayısal' : '')}
      ${lv === 'Dershane' && txt('prep', 'Hangi sınava hazırlık', '', PREP_EXAMS)}
      ${lv === 'Dil kursu' && txt('lang', 'Dil', '', LANGS)}
      ${lv === 'Dil kursu' && html`<div class="field"><label for="sch-langLevel">Seviye</label><div class="ctl"><select class="in" id="sch-langLevel" value=${v.langLevel || ''} onChange=${(e) => set('langLevel', e.target.value || null)}>
        <option value="">Seçilmedi</option>${LANG_LEVELS.map((o) => html`<option value=${o}>${o}</option>`)}</select></div></div>`}
      <div class="field"><label for="sch-from">Başlangıç yılı</label><div class="ctl"><input class="in num" id="sch-from" inputmode="numeric" placeholder="ör. 2003" value=${v.from || ''} onInput=${(e) => set('from', e.target.value)} /></div></div>
      ${v.status !== 'ongoing' && html`<div class="field"><label for="sch-to">Bitiş yılı</label><div class="ctl"><input class="in num" id="sch-to" inputmode="numeric" placeholder="ör. 2008" value=${v.to || ''} onInput=${(e) => set('to', e.target.value)} /></div></div>`}
      <div class="field" style=${{ display: 'block' }}><span class="lbl">Durum</span><div style=${{ marginTop: '6px' }} id="sch-status"><${Seg} value=${v.status || ''} options=${Object.entries(SCHOOL_STATUS).map(([k, l]) => [k, k === 'done' && SCHOOL_REAL.has(lv) ? 'Mezun' : l])} onChange=${(x) => set('status', x)} /></div></div>
      ${SCHOOL_REAL.has(lv) && lv !== 'Anaokulu' && txt('grade', 'Mezuniyet notu', SCHOOL_UNI.has(lv) ? 'ör. 3,12 / 4' : 'ör. 85,40')}
      ${(lv === 'Dil kursu' || lv === 'Kurs') && html`<div class="field"><span class="lbl">Sertifika</span><div class="ctl" id="sch-cert"><${Seg} value=${v.cert || ''} options=${[['Var', 'Var'], ['Yok', 'Yok']]} onChange=${(x) => set('cert', x === v.cert ? null : x)} /></div></div>`}
      ${txt('note', 'Not', '')}
    </div>
    ${v.from && v.to && yr(v.to) && yr(v.from) && yr(v.to) < yr(v.from) && html`<p class="note">Bitiş yılı başlangıçtan önce olamaz.</p>`}
    <p class="note">Yalnız yıl girilir; Akış'a ve takvime düşmez. Yılı bilmiyorsan boş bırakabilirsin.</p>
    <button class="btn primary block" onClick=${save} disabled=${bad}>Kaydet</button>
    ${ex && html`<div style=${{ marginTop: '10px' }}><button class="btn block danger" id="sch-del" onClick=${del}>Bu kaydı sil</button></div>`}`}
  <//>`;
}

// ---------- Kurslar ve eğitimler (Eğitim kayıtları, ders ders) ----------
const eduKey = (a) => (((a.values && a.values.name) || '').trim() || 'Adsız eğitim').toLocaleLowerCase(TR);
function eduCourses() {
  const all = Store.list('activities').filter((a) => a.typeId === 'education' && !a.approx && a.start <= Date.now()).sort((a, b) => b.start - a.start);
  const m = new Map();
  for (const a of all) {
    const k = eduKey(a); let c = m.get(k);
    if (!c) { c = { key: k, name: ((a.values || {}).name || '').trim() || 'Adsız eğitim', lessons: [], v: {} }; m.set(k, c); }
    c.lessons.push(a);
    for (const f of ['inst', 'kind', 'mode', 'platform', 'cert', 'eduStart', 'eduEnd']) if (c.v[f] == null && a.values && a.values[f] != null && a.values[f] !== '') c.v[f] = a.values[f];
  }
  const today = new Date().setHours(0, 0, 0, 0);
  const out = [...m.values()].map((c) => {
    const last = c.lessons[0], first = c.lessons[c.lessons.length - 1];
    const mins = c.lessons.reduce((t, a) => t + (Q.duration(a) || 0), 0), cost = c.lessons.reduce((t, a) => t + actSpent(a), 0);
    const start = c.v.eduStart || first.start, end = c.v.eduEnd || null;
    const ongoing = end ? end >= today : Date.now() - last.start < 30 * 86400e3;
    return { ...c, last, first, mins, cost, start, end: end || (ongoing ? null : last.start), ongoing, cert: c.v.cert === 'Sertifikalı' };
  });
  return { all, courses: out.sort((a, b) => (b.ongoing - a.ongoing) || b.last.start - a.last.start) };
}

function EduChart({ all }) {
  const [unit, setUnit] = useState('month');
  const [what, setWhat] = useState('hours');
  const [off, setOff] = useState(0);
  const first = all.reduce((m, a) => Math.min(m, a.start), Infinity);
  const nowY = new Date().getFullYear();
  let bks, label;
  if (unit === 'week') {
    const s0 = startOfWeek(new Date());
    bks = []; for (let i = 11; i >= 0; i--) { const s = addDays(s0, -7 * i); bks.push({ s: s.getTime(), e: addDays(s, 7).getTime(), label: s.getDate() + ' ' + MONTHS_SHORT[s.getMonth()], long: F.shortDate(s) + ' haftası' }); }
    label = 'Son 12 hafta';
  } else if (unit === 'month') { const p = period('year', off); bks = buckets('year', p); label = p.label; }
  else { const y0 = Math.min(nowY - 4, isFinite(first) ? new Date(first).getFullYear() : nowY); bks = []; for (let y = y0; y <= nowY; y++) bks.push({ s: new Date(y, 0, 1).getTime(), e: new Date(y + 1, 0, 1).getTime(), label: String(y), long: String(y) }); label = 'Yıllara göre'; }
  const data = fill(bks, all, (a) => a.start, what === 'hours' ? (a) => (Q.duration(a) || 0) : () => 1);
  const fmt = what === 'hours' ? (m) => (m ? F.dur(m) : '0') : (x) => x + ' ders';
  const p = period('year', off);
  return html`<div class="section-h">${{ week: 'Haftalık', month: 'Aylık', year: 'Yıllık' }[unit]} ${what === 'hours' ? 'ders saati' : 'ders sayısı'}</div>
    <div class="chips" id="edu-what">${[['hours', 'Ders saati'], ['count', 'Ders sayısı']].map(([k, l]) => html`<button class=${'chip' + (what === k ? ' on' : '')} onClick=${() => setWhat(k)}>${l}</button>`)}</div>
    <div class="chips" id="edu-units" style=${{ marginTop: '6px' }}>${[['week', 'Haftalık'], ['month', 'Aylık'], ['year', 'Yıllık']].map(([k, l]) => html`<button class=${'chip' + (unit === k ? ' on' : '')} onClick=${() => { setUnit(k); setOff(0); }}>${l}</button>`)}</div>
    ${unit === 'month' && html`<div class="cal-h" style=${{ margin: '8px 0 0' }}>
      <button class="iconbtn" aria-label="Önceki yıl" disabled=${!(first < p.s)} onClick=${() => setOff(off - 1)}><${Icon} name="back" size=${16} /></button>
      <h2 style=${{ fontSize: '16px' }}>${p.label}</h2>
      <button class="iconbtn" aria-label="Sonraki yıl" disabled=${off >= 0} onClick=${() => setOff(off + 1)}><${Icon} name="right" size=${16} /></button></div>`}
    <div id="edu-chart"><${BarChart} data=${data} fmt=${fmt} label=${label + ' · ' + (what === 'hours' ? 'ders saati' : 'ders sayısı')} /></div>`;
}

function EduCourseRow({ c }) {
  const dates = F.shortDate(c.start) + ' – ' + (c.ongoing ? 'devam ediyor' : F.shortDate(c.end));
  return html`<button class="row tap edu-course" onClick=${() => Nav.push(EduCourseSheet, { k: c.key })}>
    <span class="badge sm" style=${{ '--c': c.ongoing ? '#16a34a' : '#64748b' }}>${c.cert ? '📜' : '🎓'}</span>
    <div class="main"><div class="title">${c.name}</div>
      <div class="sub">${[c.v.kind, c.v.inst, c.v.mode === 'Online' ? 'Online' + (c.v.platform ? ' (' + c.v.platform + ')' : '') : c.v.mode].filter(Boolean).join(' · ')}</div>
      <div class="sub">${dates} · ${c.lessons.length} ders${c.mins ? ' · ' + fmtHours(c.mins) : ''}${c.cost ? ' · ' + F.money(c.cost) : ''}</div></div>
    <span class=${'tag' + (c.ongoing ? ' plan' : '')}>${c.ongoing ? 'Devam ediyor' : 'Bitti'}</span></button>`;
}

function EduCourseSheet({ k }) {
  useStore();
  const c = eduCourses().courses.find((x) => x.key === k);
  if (!c) return html`<${Sheet} title="Eğitim" left=${html`<${Back} />`}><${Empty} title="Kayıt kalmadı" /><//>`;
  return html`<${Sheet} title=${'🎓 ' + c.name} left=${html`<${Back} />`}>
    <div class="tiles" style=${{ marginTop: '12px' }} id="edu-c-tiles">
      <${Tile} k="Ders" v=${c.lessons.length} /><${Tile} k="Toplam süre" v=${c.mins ? fmtHours(c.mins) : '–'} /><${Tile} k="Harcama" v=${c.cost ? F.money(c.cost) : '–'} cls=${c.cost ? 'expense' : ''} />
    </div>
    <div class="group" style=${{ marginTop: '10px' }}>
      ${[['Eğitim türü', c.v.kind], ['Kurum', c.v.inst], ['Şekil', c.v.mode], ['Platform', c.v.platform], ['Başlangıç', F.shortDate(c.start)], ['Bitiş', c.ongoing ? 'Devam ediyor' : F.shortDate(c.end)], ['Sertifika', c.v.cert]].filter((x) => x[1]).map(([l, x]) => html`<div class="field"><span class="lbl">${l}</span><div class="ctl">${x}</div></div>`)}
    </div>
    <div class="section-h"><span>Dersler</span><span class="right muted">en son en üstte</span></div>
    <div class="group" id="edu-c-lessons">${c.lessons.map((a) => html`<${ActivityRow} a=${a} showDate=${true} />`)}</div>
  <//>`;
}

function EduStats() {
  useStore();
  const [showAll, setShowAll] = useState(false);
  const { all, courses } = eduCourses();
  const schoolCerts = Schools.list().filter((s) => s.cert === 'Var');
  if (!all.length) return schoolCerts.length ? html`<${EduCerts} courses=${[]} schools=${schoolCerts} />` : null;
  const yr = new Date().getFullYear(), y0 = new Date(yr, 0, 1).getTime();
  const mins = all.reduce((t, a) => t + (Q.duration(a) || 0), 0);
  const yCourses = courses.filter((c) => c.lessons.some((a) => a.start >= y0)).length;
  const certs = courses.filter((c) => c.cert);
  return html`<div id="edu-stats">
    <div class="section-h">Kurslar ve eğitimler</div>
    <div class="tiles">
      <${Tile} k="Farklı eğitim" v=${courses.length} />
      <${Tile} k="Toplam ders" v=${all.length} />
      <${Tile} k="Toplam süre" v=${mins ? fmtHours(mins) : '–'} />
    </div>
    <div class="tiles two" style=${{ marginTop: '8px' }}>
      <${Tile} k=${yr + ' eğitim'} v=${yCourses} />
      <${Tile} k="Sertifika" v=${certs.length + schoolCerts.length} />
    </div>
    <div class="section-h"><span>Eğitimlerim</span><span class="right muted">${courses.filter((c) => c.ongoing).length} devam ediyor</span></div>
    <div class="group" id="edu-courses">${(showAll ? courses : courses.slice(0, 10)).map((c) => html`<${EduCourseRow} c=${c} />`)}</div>
    ${courses.length > 10 && !showAll && html`<button class="btn" style=${{ width: '100%', marginTop: '8px' }} onClick=${() => setShowAll(true)}>Hepsini göster (${courses.length})</button>`}
    <${EduCerts} courses=${certs} schools=${schoolCerts} />
    <${EduChart} all=${all} />
  </div>`;
}

function EduCerts({ courses, schools }) {
  if (!courses.length && !schools.length) return null;
  return html`<div class="section-h">📜 Sertifikalarım</div>
    <div class="group" id="edu-certs">
      ${courses.map((c) => html`<button class="row tap" onClick=${() => Nav.push(EduCourseSheet, { k: c.key })}><span class="badge sm" style=${{ '--c': '#ca8a04' }}>📜</span>
        <div class="main"><div class="title">${c.name}</div><div class="sub">${[c.v.inst, c.ongoing ? 'devam ediyor' : F.shortDate(c.end)].filter(Boolean).join(' · ')}</div></div></button>`)}
      ${schools.map((s) => html`<button class="row tap" onClick=${() => Nav.push(SchoolEditor, { id: s.id })}><span class="badge sm" style=${{ '--c': '#ca8a04' }}>📜</span>
        <div class="main"><div class="title">${s.name || s.level}</div><div class="sub">${[s.level, s.lang, s.city, s.to || (s.status === 'ongoing' ? 'devam ediyor' : '')].filter(Boolean).join(' · ')}</div></div></button>`)}
    </div>`;
}
