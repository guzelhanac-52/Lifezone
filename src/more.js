/* Daha: arşiv ve istatistik, türler. Ve uygulamanın kabuğu. */

function MoreTab() {
  useStore();
  const n = Store.list('activities').length;
  const row = (emoji, color, title, sub, onClick) => html`<button class="row tap" onClick=${onClick}><${Badge} emoji=${emoji} color=${color} size="sm" /><div class="main"><div class="title">${title}</div><div class="sub">${sub}</div></div><span class="chev"><${Icon} name="right" size=${18} /></span></button>`;
  return html`<div class="screen">
    <${TopBar} title="Ayarlar" />
    <div class="wrap">
      <div class="section-h">Aktiviteler ve arşiv</div>
      <div class="group">
        ${row('🧩', '#7c3aed', 'Türler', 'Aktivite ve arşiv türleri, alanları, varsayılan süreler', () => Nav.push(TypesScreen))}
        ${row('📍', '#c2413a', 'Mekânlarım', Store.list('places').length + ' kayıtlı yer', () => Nav.push(PlacesScreen))}
        ${row('🏠', '#c2413a', 'Ev', homeId() ? Store.get('places', homeId()).name : 'Seçilmedi: ev rutinleri için evini seç', () => Nav.push(HomeScreen))}
      </div>
      <div class="section-h">Gelir-gider</div>
      <div class="group">
        ${row('🏦', '#2563eb', 'Hesaplar', M.accounts().length + ' hesap', () => Nav.push(AccountsScreen))}
        ${row('🧾', '#b4452f', 'Gider kategorileri', M.mains(false).length + ' ana, ' + M.cats(false).filter((c) => c.parentId).length + ' alt kategori', () => Nav.push(CategoriesScreen, { income: false }))}
        ${row('💰', '#1f8a4c', 'Gelir kategorileri', M.mains(true).length + ' kategori', () => Nav.push(CategoriesScreen, { income: true }))}
      </div>
      <div class="section-h">Kayıtlar</div>
      <div class="group">
        <div class="field"><span class="lbl">Depolama</span><div class="ctl">${Store.remote ? 'Gizli GitHub deposu' : Store.mode === 'cloud' ? 'Bulut (sadece sen)' : 'Bu tarayıcı'}</div></div>
        <div class="field"><span class="lbl">Aktivite</span><div class="ctl num">${n}</div></div>
        <div class="field"><span class="lbl">Arşiv öğesi</span><div class="ctl num">${Store.list('items').length}</div></div>
        <div class="field"><span class="lbl">Mekân</span><div class="ctl num">${Store.list('places').length}</div></div>
      </div>
      <p class="note">${Store.remote
        ? 'Kayıtların gizli GitHub deponda duruyor; yalnızca senin anahtarınla okunabilir. iPhone, iPad ve bilgisayarda aynı anahtarla açınca hepsinde aynı kayıtları görürsün; bağlantı yokken girdiklerin bağlantı gelince gönderilir. Her kayıt GitHub\'da geçmişiyle saklanır.'
        : Store.mode === 'cloud'
        ? 'Kayıtların Claude hesabındaki gizli alanında duruyor. Bu sayfayı iPhone ve iPad\'de aynı hesapla açınca ikisinde de aynı kayıtları görürsün. Sayfayı paylaşsan bile başkası senin kayıtlarını göremez.'
        : 'Bu görünümde kayıtlar sadece bu tarayıcıda duruyor.'}</p>
      <div class="section-h">Demo</div>
      <div class="group" id="demo-group">${DEMO
        ? html`${row('↩️', '#1f8a4c', 'Demodan çık', 'Gerçek kayıtlarıma dön', demoExit)}
          ${row('🔄', '#7c3aed', 'Demoyu baştan kur', 'Demoda yaptığın değişiklikler silinir, sahte kayıtlar yeniden oluşur', () => askConfirm('Demo baştan kurulsun mu? (Gerçek kayıtların etkilenmez.)', 'Baştan kur', demoReset))}`
        : row('🧪', '#7c3aed', 'Demo verisiyle dene', 'Uygulamayı 5 aylık sahte kayıtlarla açar; gerçek kayıtlarına dokunmaz', demoStart)}</div>
      <p class="note">${DEMO ? 'Şu an DEMO açık: gördüğün kayıtlar sahte ve sadece bu cihazda. Burada ekleyip sildiklerin gerçek kayıtlarına gitmez.' : 'Demo açıkken GitHub\'a hiç bağlanılmaz; gerçek kayıtların olduğu gibi kalır. Çıkınca kaldığın yerden devam edersin.'}</p>
      <${BackupGroup} />
      <p class="note" id="app-version" style=${{ textAlign: 'center', paddingTop: '18px' }}>Lifezone ${APP_VERSION}</p>
    </div>
  </div>`;
}

// v0.66: uygulama her açılışta Akış'ın takvim görünümünde, bugünde başlar; son sekme/görünüm kalıcı hatırlanmaz.
// 'lifezone.tab' / 'lifezone.flowview' yalnızca tek seferlik başlangıç ipucu (testler kullanır): okunur ve silinir, uygulama yazmaz.
const takeOnce = (k) => { try { const v = localStorage.getItem(k); localStorage.removeItem(k); return v; } catch (e) { return null; } };
let flowView = takeOnce('lifezone.flowview') === 'map' ? 'map' : 'cal';
const START_TAB = takeOnce('lifezone.tab');
const RESUME_MS = 30 * 60 * 1000; // arka planda bu kadar kalınca dönüşte Akış/bugün'e sıfırlanır

/** Akış: takvim + gün çizelgesi ya da harita, üstteki düğmeyle geçilir (oturum içinde hatırlanır). */
function FlowTab() {
  const [view, setView] = useState(() => flowView);
  const sw = (v) => { flowView = v; setView(v); };
  return view === 'map' ? html`<${MapTab} onCalendar=${() => sw('cal')} />` : html`<${TimelineTab} onMap=${() => sw('map')} />`;
}

/** Ev: mekânsız girilen ev rutinleri (uyku, duş, diş fırçalama…) akışta ve haritada bu mekânın altına düşer. */
function HomeScreen() {
  useStore();
  const hid = homeId(), p = hid && Store.get('places', hid);
  const pick = (id) => {
    const np = Store.get('places', id);
    if (np && !np.kind) Store.save('places', { ...np, kind: 'Ev' });
    setHome(id); toast('Ev kaydedildi');
  };
  const types = Q.types(true).filter((t) => t.atHome);
  return html`<${Sheet} title="Ev" left=${html`<${Back} />`}>
    <div class="group">
      ${p ? html`<button class="row tap" id="home-place" onClick=${() => Nav.push(PlaceSummary, { id: p.id })}>
          <span class="badge sm" style=${{ '--c': '#c2413a' }}>${placeEmoji(p) || '🏠'}</span>
          <div class="main"><div class="title">${p.name}</div><div class="sub">${[p.kind, p.city, placeIncomplete(p) ? '⚠️ konumu girilmemiş' : null].filter(Boolean).join(' · ')}</div></div>
          <span class="chev"><${Icon} name="right" size=${18} /></span></button>`
        : html`<div class="row muted">Henüz ev seçilmedi.</div>`}
    </div>
    <div style=${{ marginTop: '12px', display: 'grid', gap: '8px' }}>
      <button class="btn primary block" id="home-pick" onClick=${() => Nav.push(PlacePicker, { value: hid, onPick: pick })}>${p ? 'Evi değiştir' : 'Evimi seç'}</button>
      ${p && html`<button class="btn block" id="home-edit" onClick=${() => Nav.push(PlaceEditor, { id: p.id })}>Adresini / konumunu düzenle</button>`}
      ${p && html`<button class="btn block" id="home-clear" onClick=${() => { setHome(null); toast('Ev kaldırıldı'); }}>Evi kaldır</button>`}
    </div>
    <p class="note">Uyku, duş gibi ev rutinlerini eklerken yer olarak ev kendiliğinden seçili gelir; istersen değiştirirsin. Mekân girmeden eklenen ev rutinleri de akışta ve haritada evin altında görünür.</p>
    <div class="section-h">Evde sayılan türler</div>
    <div class="group">${types.length ? types.map((t) => html`<button class="row tap" onClick=${() => Nav.push(TypeEditor, { id: t.id })}>
        <${Badge} emoji=${t.emoji} color=${t.color} size="sm" /><div class="main"><div class="title">${t.name}</div>${t.homeIf ? html`<div class="sub">Yalnız “${t.homeIf[1]}” seçilince</div>` : ''}</div>
        <span class="chev"><${Icon} name="right" size=${18} /></span></button>`) : html`<div class="row muted">Yok</div>`}</div>
    <p class="note">Değiştirmek için türe dokun: “Mekân girilmezse Ev'de say”.</p>
  <//>`;
}

const ArchiveTab = () => html`<${StatsScreen} asTab=${true} />`;

function PlacesScreen() {
  useStore();
  return html`<${Sheet} title="Mekânlarım" right=${html`<button class="linkbtn" onClick=${() => Nav.push(PlaceEditor, {})}>Ekle</button>`}>
    ${Q.places().some(placeIncomplete) && html`<div class="section-h" id="pl-pending-h">Bilgisi girilmemiş mekânlar <span class="right muted num">${Q.places().filter(placeIncomplete).length}</span></div>
      <div class="group">${Q.places().filter(placeIncomplete).map((p) => html`<button class="row tap" onClick=${() => Nav.push(PlaceEditor, { id: p.id })}>
        <span class="badge sm" style=${{ '--c': '#ca8a04' }}>⚠️</span><div class="main"><div class="title">${p.name}</div><div class="sub">Bilgilerini girmek için dokun</div></div>
        <span class="chev"><${Icon} name="right" size=${18} /></span></button>`)}</div><div class="section-h">Tüm mekânlar</div>`}
    ${Q.places().length ? html`<div class="group">${Q.places().map((p) => {
      const { visits, spent } = placeStats(p.id);
      return html`<button class="row tap" onClick=${() => Nav.push(PlaceSummary, { id: p.id })}>
        <span class="badge sm" style=${{ '--c': '#c2413a' }}>${placeEmoji(p) || '📍'}</span>
        <div class="main"><div class="title">${p.name}</div><div class="sub">${[placeIncomplete(p) ? '⚠️ bilgisi eksik' : null, p.kind, p.city, visits.length + ' ziyaret'].filter(Boolean).join(' · ')}</div></div>
        ${spent > 0 && html`<div class="end expense">${F.money(spent)}</div>`}</button>`;
    })}</div>` : html`<${Empty} title="Henüz mekân yok">Sağ üstten ya da aktivite eklerken mekân ekleyebilirsin.<//>`}
  <//>`;
}

function HabitsScreen() {
  useStore();
  const habits = Q.habits(true);
  const today = new Date();
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  return html`<${Sheet} title="Rutinler" right=${html`<button class="linkbtn" onClick=${() => Nav.push(HabitEditor, {})}>Ekle</button>`}>
    <p class="note" style=${{ paddingTop: 0 }}>Daireye dokununca bugün için işaretlenir, eksiye dokununca geri alınır.</p>
    <div class="group" style=${{ marginTop: '8px' }}>${habits.map((h) => {
      const n = Q.habitCount(h.id, today), t = Math.max(1, h.target || 1), st = habitStreak(h);
      return html`<div class="row" style=${{ opacity: h.archived ? 0.5 : 1 }}>
        <button class=${'hchip' + (n >= t ? ' done' : '')} style=${{ '--c': h.color, '--p': Math.min(1, n / t), padding: '4px', boxShadow: 'none', background: 'none' }} aria-label=${h.name + ' işaretle'} onClick=${() => logHabit(h.id, 1)}>
          <span class="ring" style=${{ width: '42px', height: '42px' }}><span style=${{ width: '34px', height: '34px', fontSize: '18px' }}>${n >= t ? '✓' : h.emoji}</span></span></button>
        <div class="main">
          <div class="title">${h.name}${h.archived ? ' (arşiv)' : ''}</div>
          <div class="week" style=${{ '--c': h.color }}>${week.map((d) => { const c = Q.habitCount(h.id, d); return html`<i class=${c >= t ? 'full' : c > 0 ? 'half' : ''} title=${F.shortDate(d)}></i>`; })}
            ${st > 1 && html`<span class="tiny" style=${{ marginLeft: '6px', fontWeight: 700 }}>🔥 ${st} gün</span>`}</div>
        </div>
        <span class="num small muted">${n}/${t}</span>
        <button class="iconbtn" aria-label="Geri al" disabled=${!n} onClick=${() => logHabit(h.id, -1)}>−</button>
        <button class="iconbtn" aria-label="Düzenle" onClick=${() => Nav.push(HabitEditor, { id: h.id })}><${Icon} name="edit" size=${16} /></button>
      </div>`;
    })}</div>
    ${habits.length > 1 && html`<p class="note">Sırayı rutin düzenleme ekranından değiştirebilirsin.</p>`}
  <//>`;
}

function HabitEditor({ id }) {
  const ex = Store.get('habits', id);
  const [s, setS] = useState(ex ? { ...ex } : { name: '', emoji: '✅', color: '#16a34a', target: 1, archived: false, order: Store.list('habits').length });
  const up = (p) => setS((x) => ({ ...x, ...p }));
  const save = () => { Store.save('habits', { ...s, name: s.name.trim() }); Nav.pop(); };
  const move = (dir) => {
    const list = Q.habits(true), i = list.findIndex((x) => x.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    list.forEach((x, k) => Store.save('habits', { ...x, order: k }));
    up({ order: j });
  };
  const del = () => askConfirm('Rutin silinsin mi? Geçmiş işaretleri istatistiklerden kalkar.', 'Sil', () => { Store.remove('habits', id); Nav.pop(); });
  return html`<${Sheet} title=${ex ? 'Rutini düzenle' : 'Yeni rutin'} left=${html`<${Back} />`} right=${html`<button class="linkbtn" disabled=${!s.name.trim()} onClick=${save}>Kaydet</button>`}>
    <div class="hero"><${Badge} emoji=${s.emoji} color=${s.color} size="lg" />
      <input class="in" id="h-name" style=${{ textAlign: 'left', fontSize: '19px', fontWeight: 700 }} placeholder="Rutin adı" value=${s.name} onInput=${(e) => up({ name: e.target.value })} /></div>
    <div class="group" style=${{ marginTop: '12px' }}>
      <div class="field"><span class="lbl">Günlük hedef</span><div class="ctl">
        <button class="iconbtn" aria-label="Azalt" onClick=${() => up({ target: Math.max(1, (s.target || 1) - 1) })}>−</button>
        <b class="num" style=${{ minWidth: '28px', textAlign: 'center' }}>${s.target}</b>
        <button class="iconbtn" aria-label="Artır" onClick=${() => up({ target: Math.min(30, (s.target || 1) + 1) })}>+</button></div></div>
      ${ex && html`<div class="field"><span class="lbl">Sıra</span><div class="ctl"><button class="btn small" onClick=${() => move(-1)}>Yukarı</button><button class="btn small" onClick=${() => move(1)}>Aşağı</button></div></div>`}
      ${ex && html`<div class="field"><label for="h-arch">Arşivle</label><div class="ctl"><input type="checkbox" id="h-arch" checked=${!!s.archived} onChange=${(e) => up({ archived: e.target.checked })} /></div></div>`}
    </div>
    <div class="section-h">Simge <span class="right muted">listede yoksa kutuya yaz</span></div>
    <div class="group"><div class="field"><label for="h-emoji">Emoji</label><div class="ctl"><input class="in" id="h-emoji" value=${s.emoji} maxlength="4" onInput=${(e) => e.target.value && up({ emoji: e.target.value })} /></div></div>
      <${PickGrid} items=${EMOJIS} value=${s.emoji} onPick=${(v) => up({ emoji: v })} /></div>
    <div class="section-h">Renk</div>
    <div class="group"><${PickGrid} items=${COLORS} value=${s.color} swatch=${true} onPick=${(v) => up({ color: v })} /></div>
    ${ex && html`<div style=${{ marginTop: '18px' }}><button class="btn danger block" onClick=${del}>Rutini sil</button></div>`}
  <//>`;
}

function TypesScreen() {
  useStore();
  const types = Q.types(true), itemTypes = Q.itemTypes(true);
  const add = (mode) => {
    const base = mode === 'item'
      ? { mode: 'item', name: 'Yeni arşiv türü', usesDuration: false, usesCost: true, usesPlace: false, usesTicket: false, category: 'Alışveriş', fields: [], order: 200 + itemTypes.length }
      : { mode: 'activity', name: 'Yeni tür', usesDuration: true, usesCost: true, usesPlace: true, usesTicket: false, category: 'Diğer', fields: [{ id: newId().slice(0, 8), name: 'Ad', kind: 'text' }], order: types.length };
    const id = Store.save('types', { ...base, emoji: '⭐', color: COLORS[Math.floor(Math.random() * COLORS.length)] });
    Nav.push(TypeEditor, { id });
  };
  const flags = (t) => [t.usesCost ? 'ücretli' : 'ücretsiz', t.usesTicket ? 'biletli' : null].filter(Boolean).join(', ');
  const row = (t, n, unit) => html`<button class="row tap" style=${{ opacity: t.archived ? 0.5 : 1 }} onClick=${() => Nav.push(TypeEditor, { id: t.id })}>
    <${Badge} emoji=${t.emoji} color=${t.color} /><div class="main"><div class="title">${t.name}${t.archived ? ' (gizli)' : ''}</div><div class="sub">${(t.fields || []).length} alan · ${flags(t)} · ${n} ${unit}</div></div>
    <span class="chev"><${Icon} name="right" size=${18} /></span></button>`;
  return html`<${Sheet} title="Türler" left=${html`<${Back} />`}>
    <div class="section-h">Aktivite türleri <span class="right muted">yaptığın şeyler</span></div>
    <div class="group">${types.map((t) => row(t, Store.list('activities').filter((a) => a.typeId === t.id).length, 'kayıt'))}
      <button class="row tap" onClick=${() => add('activity')}><span style=${{ color: 'var(--accent)', fontWeight: 700 }}>+ Yeni aktivite türü</span></button></div>
    <div class="section-h">Arşiv türleri <span class="right muted">sakladığın şeyler</span></div>
    <div class="group">${itemTypes.map((t) => row(t, Store.list('items').filter((i) => i.typeId === t.id).length, 'öğe'))}
      <button class="row tap" onClick=${() => add('item')}><span style=${{ color: 'var(--accent)', fontWeight: 700 }}>+ Yeni arşiv türü</span></button></div>
    <p class="note">Hazır şablonları istediğin gibi değiştir: alan ekle, sil, adını değiştir. Arşiv türleri (kitap, oyun…) bir kere eklenir, sonra aktivitelerde "Arşivden seçim" alanıyla seçilir.</p>
  <//>`;
}

function TypeEditor({ id }) {
  useStore();
  const t = Store.get('types', id);
  const [s, setS] = useState(t ? JSON.parse(JSON.stringify(t)) : null);
  const [adding, setAdding] = useState(false);
  if (!t || !s) return html`<${Sheet} title="Tür"><${Empty} title="Tür bulunamadı">Silinmiş olabilir.<//><//>`;
  const up = (p) => setS((x) => ({ ...x, ...p }));
  const fields = s.fields || [];
  const setFields = (f) => up({ fields: f });
  const moveField = (i, dir) => { const f = [...fields], j = i + dir; if (j < 0 || j >= f.length) return; [f[i], f[j]] = [f[j], f[i]]; setFields(f); };
  const save = () => { Store.save('types', { ...s, name: s.name.trim() || 'Adsız tür' }); toast('Tür kaydedildi'); Nav.pop(); };
  const isItem = s.mode === 'item';
  const coll = isItem ? 'items' : 'activities';
  const count = Store.list(coll).filter((a) => a.typeId === id).length;
  const del = () => askConfirm(`“${t.name}” ve ${count} kaydı silinsin mi? Geçmişi korumak için gizlemeyi düşün.`, 'Sil', () => {
    Nav.pop();
    Store.list(coll).filter((a) => a.typeId === id).forEach((a) => Store.remove(coll, a.id));
    Store.remove('types', id);
  });
  const addField = (kind) => {
    const f = { id: newId().slice(0, 8), name: KINDS[kind], kind };
    if (kind === 'choice') f.options = ['Seçenek 1', 'Seçenek 2'];
    if (kind === 'item') f.itemTypes = Q.itemTypes().slice(0, 1).map((x) => x.id);
    setFields([...fields, f]);
    Nav.push(FieldEditor, { field: f, onSave: (nf) => setS((x) => ({ ...x, fields: x.fields.map((y) => (y.id === nf.id ? nf : y)) })) });
  };
  return html`<${Sheet} title=${s.name || 'Tür'} left=${html`<${Back} />`} right=${html`<button class="linkbtn" onClick=${save}>Kaydet</button>`}>
    <div class="hero"><${Badge} emoji=${s.emoji} color=${s.color} size="lg" />
      <input class="in" id="t-name" style=${{ textAlign: 'left', fontSize: '19px', fontWeight: 700 }} placeholder="Tür adı" value=${s.name} onInput=${(e) => up({ name: e.target.value })} /></div>

    <div class="section-h">Genel</div>
    <div class="group">
      ${!isItem && html`<div class="field"><label for="t-dur">Süre / bitiş saati</label><div class="ctl"><input type="checkbox" id="t-dur" checked=${s.usesDuration} onChange=${(e) => up({ usesDuration: e.target.checked })} /></div></div>`}
      ${!isItem && s.usesDuration && html`<div class="field"><label for="t-durin">Bitiş yerine süre sor</label><div class="ctl"><input type="checkbox" id="t-durin" checked=${!!s.durationInput} onChange=${(e) => up({ durationInput: e.target.checked })} /></div></div>`}
      <div class="field"><label for="t-cost">${isItem ? 'Genelde satın alınır (ücret sorulur)' : 'Ücretli (gelir-gidere yazılır)'}</label><div class="ctl"><input type="checkbox" id="t-cost" checked=${s.usesCost} onChange=${(e) => up({ usesCost: e.target.checked })} /></div></div>
      ${s.usesCost && html`<div class="field"><label for="t-cat">Varsayılan kategori</label><div class="ctl"><${CatButton} id="t-cat" income=${false} value=${M.typeCat(s)} onChange=${(v) => up({ catId: v })} /></div></div>`}
      ${!isItem && html`<div class="field"><label for="t-ticket">Önceden bilet alınabilir</label><div class="ctl"><input type="checkbox" id="t-ticket" checked=${!!s.usesTicket} onChange=${(e) => up({ usesTicket: e.target.checked })} /></div></div>`}
      ${!isItem && html`<div class="field"><label for="t-place">Mekân (haritaya düşer)</label><div class="ctl"><input type="checkbox" id="t-place" checked=${s.usesPlace} onChange=${(e) => up({ usesPlace: e.target.checked })} /></div></div>`}
      ${!isItem && !s.transport && html`<div class="field"><label for="t-home">Mekân girilmezse Ev'de say</label><div class="ctl"><input type="checkbox" id="t-home" checked=${!!s.atHome} onChange=${(e) => up({ atHome: e.target.checked })} /></div></div>`}
      ${!isItem && html`<div class="field"><label for="t-feed">Akışta ve takvimde göster</label><div class="ctl"><input type="checkbox" id="t-feed" checked=${!s.noFeed} onChange=${(e) => up({ noFeed: !e.target.checked })} /></div></div>`}
      ${!isItem && html`<div class="field"><label for="t-map">Haritada göster</label><div class="ctl"><input type="checkbox" id="t-map" checked=${!s.noMap} onChange=${(e) => up({ noMap: !e.target.checked })} /></div></div>`}
      ${!isItem && (s.noFeed || s.noMap) && html`<p class="note" style=${{ padding: '4px 16px 8px' }}>Gizlenen kayıtlar istatistikte, gelir-giderde ve arşivde yine görünür.</p>`}
      <div class="field"><label for="t-arch">Gizle (ekleme listesinde gösterme)</label><div class="ctl"><input type="checkbox" id="t-arch" checked=${!!s.archived} onChange=${(e) => up({ archived: e.target.checked })} /></div></div>
    </div>
    <p class="note">${isItem ? 'Ad, durum (sırada / devam ediyor / bitti), satın alma bilgisi ve not her öğede otomatik olarak var.' : 'Başlangıç zamanı ve not her kayıtta otomatik olarak var. Ücretsiz türlerde ücret sorulmaz. Biletli türlerde bilet alma tarihi, yeri, koltuk ve bilet no girilebilir; ileri tarihli kayıtlar "Yaklaşanlar"da durur.'}</p>

    <div class="section-h">Özel alanlar</div>
    <div class="group">
      ${fields.map((f, i) => html`<div class="row">
        <button class="main" style=${{ border: 0, background: 'none', textAlign: 'left', padding: 0 }} onClick=${() => Nav.push(FieldEditor, { field: f, onSave: (nf) => setS((x) => ({ ...x, fields: x.fields.map((y) => (y.id === nf.id ? nf : y)) })) })}>
          <div class="title">${f.name}</div><div class="sub">${KINDS[f.kind]}${f.unit ? ' · ' + f.unit : ''}${f.kind === 'choice' ? ' · ' + (f.options || []).join(', ') : ''}${f.kind === 'item' ? ' · ' + (f.itemTypes || []).map((x) => (Store.get('types', x) || {}).name).filter(Boolean).join(', ') : ''}</div></button>
        <button class="iconbtn" aria-label="Yukarı taşı" disabled=${i === 0} onClick=${() => moveField(i, -1)}>↑</button>
        <button class="iconbtn" aria-label="Aşağı taşı" disabled=${i === fields.length - 1} onClick=${() => moveField(i, 1)}>↓</button>
        <button class="iconbtn" aria-label="Alanı sil" style=${{ color: 'var(--danger)' }} onClick=${() => setFields(fields.filter((x) => x.id !== f.id))}>✕</button>
      </div>`)}
      ${adding
        ? html`<div class="field" style=${{ flexWrap: 'wrap', gap: '6px' }}>${Object.entries(KINDS).filter(([k]) => !(isItem && k === 'item')).map(([k, l]) => html`<button class="chip" onClick=${() => { setAdding(false); addField(k); }}>${l}</button>`)}</div>`
        : html`<button class="row tap" onClick=${() => setAdding(true)}><span style=${{ color: 'var(--accent)', fontWeight: 700 }}>+ Alan ekle</span></button>`}
    </div>
    <p class="note">Bir alanı silmek eski kayıtlardaki değerini gizler. Değişiklikler Kaydet'e basınca uygulanır.</p>

    <div class="section-h">Simge <span class="right muted">listede yoksa kutuya yaz</span></div>
    <div class="group"><div class="field"><label for="t-emoji">Emoji</label><div class="ctl"><input class="in" id="t-emoji" value=${s.emoji} maxlength="4" onInput=${(e) => e.target.value && up({ emoji: e.target.value })} /></div></div>
      <${PickGrid} items=${EMOJIS} value=${s.emoji} onPick=${(v) => up({ emoji: v })} /></div>
    <div class="section-h">Renk</div>
    <div class="group"><${PickGrid} items=${COLORS} value=${s.color} swatch=${true} onPick=${(v) => up({ color: v })} /></div>
    <div style=${{ display: 'grid', gap: '10px', marginTop: '20px' }}>
      <button class="btn primary block" onClick=${save}>Kaydet</button>
      <button class="btn danger block" onClick=${del}>Türü sil</button>
    </div>
  <//>`;
}

function FieldEditor({ field, onSave }) {
  useStore();
  const [f, setF] = useState({ ...field, options: [...(field.options || [])], itemTypes: [...(field.itemTypes || [])] });
  const [opt, setOpt] = useState('');
  const up = (p) => setF((x) => ({ ...x, ...p }));
  const addOpt = () => { const o = opt.trim(); if (o && !f.options.includes(o)) up({ options: [...f.options, o] }); setOpt(''); };
  const done = () => { onSave({ ...f, name: f.name.trim() || KINDS[f.kind] }); Nav.pop(); };
  return html`<${Sheet} title="Alan" left=${html`<${Back} />`} right=${html`<button class="linkbtn" onClick=${done}>Tamam</button>`}>
    <div class="group">
      <div class="field"><label for="fe-name">Alan adı</label><div class="ctl"><input class="in" id="fe-name" value=${f.name} onInput=${(e) => up({ name: e.target.value })} /></div></div>
      <div class="field"><label for="fe-kind">Tip</label><div class="ctl"><select class="in" id="fe-kind" value=${f.kind} onChange=${(e) => up({ kind: e.target.value })}>${Object.entries(KINDS).map(([k, l]) => html`<option value=${k}>${l}</option>`)}</select></div></div>
      ${f.kind === 'number' && html`<div class="field"><label for="fe-unit">Birim</label><div class="ctl"><input class="in" id="fe-unit" placeholder="sayfa, km, gol…" value=${f.unit || ''} onInput=${(e) => up({ unit: e.target.value })} /></div></div>`}
    </div>
    ${f.kind === 'item' && html`<div class="section-h">Hangi arşivden seçilsin?</div><div class="group">
      ${Q.itemTypes(true).map((it) => html`<div class="field"><label for=${'fe-it-' + it.id}>${it.emoji} ${it.name}</label><div class="ctl">
        <input type="checkbox" id=${'fe-it-' + it.id} checked=${(f.itemTypes || []).includes(it.id)} onChange=${(e) => up({ itemTypes: e.target.checked ? [...(f.itemTypes || []), it.id] : (f.itemTypes || []).filter((x) => x !== it.id) })} /></div></div>`)}</div>`}
    ${f.kind === 'choice' && html`<div class="section-h">Seçenekler</div><div class="group">
      ${f.options.map((o) => html`<div class="row"><div class="main">${o}</div><button class="iconbtn" aria-label=${o + ' sil'} style=${{ color: 'var(--danger)' }} onClick=${() => up({ options: f.options.filter((x) => x !== o) })}>✕</button></div>`)}
      <div class="field"><input class="in" id="fe-opt" style=${{ textAlign: 'left' }} placeholder="Yeni seçenek" value=${opt} onInput=${(e) => setOpt(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && addOpt()} />
        <button class="btn small" onClick=${addOpt}>Ekle</button></div></div>`}
    <div style=${{ marginTop: '20px' }}><button class="btn primary block" onClick=${done}>Tamam</button></div>
  <//>`;
}

// ---------- Kabuk ----------
const TABS = [['timeline', 'Akış', 'feed'], ['money', 'Gelir-gider', 'money'], ['add', 'Ekle', 'plus'], ['archive', 'Arşiv', 'archive'], ['more', 'Ayarlar', 'settings']];

function App() {
  useStore();
  const [tab, setTab] = useState(() => (START_TAB && START_TAB !== 'map' && START_TAB !== 'add' && TABS.some((x) => x[0] === START_TAB) ? START_TAB : 'timeline'));
  const [launch, setLaunch] = useState(0);
  useEffect(() => {
    let hiddenAt = 0;
    const onVis = () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt >= RESUME_MS) { flowView = 'cal'; setTab('timeline'); setLaunch((n) => n + 1); }
      hiddenAt = 0;
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  const [sheets, _setSheets] = useState([]);
  const [msg, _setMsg] = useState('');
  const [confirmS, _setConfirm] = useState(null);
  setSheets = _setSheets; setToastMsg = _setMsg; setConfirmState = _setConfirm;
  const go = (k) => {
    // v0.66: düzenleme/ekleme penceresi açıkken sekmelere basılmaz (pencere zaten üstünü kaplar; bu da güvence).
    if (sheets.length || confirmS) return;
    if (k === 'add') { Nav.push(AddFlow, {}); return; }
    // v0.66 (Ahmet): bir sekmeye her basışta (açık olana da) o sekmenin açılış ekranı gelir: Akış takvim + bugün, Arşiv ana liste…
    if (k === 'timeline') flowView = 'cal';
    setTab(k); setLaunch((n) => n + 1);
    try { window.scrollTo(0, 0); } catch (e) { /* yok say */ }
  };
  if (Store.mode === 'auth') return html`<div class="shell"><${LoginScreen} />${msg && html`<div class="toast" role="status">${msg}</div>`}</div>`;
  const Screen = { timeline: FlowTab, money: FinanceTab, archive: ArchiveTab, more: MoreTab }[tab] || FlowTab;
  return html`<div class="shell">
    <${Screen} key=${tab + ':' + launch} />
    <nav class="tabbar" aria-label="Sekmeler"><div class="in">
      ${TABS.map(([k, label, ic]) => k === 'add'
        ? html`<button class="tab add" aria-label="Aktivite ekle" onClick=${() => go(k)}><span class="plus"><${Icon} name=${ic} /></span></button>`
        : html`<button class=${'tab' + (tab === k ? ' on' : '')} aria-current=${tab === k ? 'page' : null} onClick=${() => go(k)}><${Icon} name=${ic} />${label}</button>`)}
    </div></nav>
    ${sheets.map((s) => html`<${s.comp} key=${s.key} ...${s.props} />`)}
    ${confirmS && html`<div class="confirm" onClick=${(e) => e.target === e.currentTarget && _setConfirm(null)}><div class="box">
      <p>${confirmS.text}</p>
      <button class="btn primary block" style=${{ background: 'var(--danger)', color: '#fff' }} onClick=${() => { const f = confirmS.onOk; _setConfirm(null); f(); }}>${confirmS.okLabel}</button>
      <button class="btn block" onClick=${() => _setConfirm(null)}>Vazgeç</button></div></div>`}
    ${msg && html`<div class="toast" role="status">${msg}</div>`}
    ${DEMO && !sheets.length && html`<button class="demo-pill" id="demo-pill" onClick=${() => askConfirm('Demodan çıkıp gerçek kayıtlarına dönülsün mü?', 'Demodan çık', demoExit)}>DEMO · çık</button>`}
  </div>`;
}

render(html`<${App} />`, document.getElementById('app'));
Store.init();
