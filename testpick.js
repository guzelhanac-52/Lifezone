// v0.87: seçilebilir listeler artık ⇕ açılır menü (select) + '+ Yeni … ekle'. Testlerde ortak yardımcı.
// pickPatch(page): page.fill bir <select>'e denk gelirse: listede varsa seçer, yoksa '+ Yeni' ile yazar.
const NEW = '__new__';
async function opts(page, sel) {
  return page.$$eval(sel + ' option', (o) => o.map((x) => x.value).filter((v) => v && v !== '__new__'));
}
async function pick(page, sel, value, fill) {
  const tag = await page.$eval(sel, (e) => e.tagName).catch(() => null);
  if (tag !== 'SELECT') return fill(sel, value);
  const all = await opts(page, sel);
  const hit = all.find((o) => o.toLocaleLowerCase('tr') === String(value).toLocaleLowerCase('tr'));
  if (hit) return page.selectOption(sel, hit);
  await page.selectOption(sel, NEW); await page.waitForTimeout(60);
  return fill(sel, value);
}
function pickPatch(page) {
  const fill = page.fill.bind(page);
  page.fill = (sel, value, o) => pick(page, sel, value, (s, v) => fill(s, v, o));
  return page;
}
module.exports = { pickPatch, opts, pick, NEW };
