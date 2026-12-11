/* Run with Playwright available. All requests in this test use a synthetic, in-memory fixture. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const origin = 'http://127.0.0.1:19832';
const web = path.resolve(__dirname, '../web');
const asOf = new Date(2026, 11, 11, 17);
const day = n => new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate() + n, 12).toLocaleDateString('en-CA');
const data = { rev: 1, settings: { lang: 'en', starting_balance: '2500', spot_starting_balance: '1000' },
  journals: [], tasks: [], trades: [], checklistEntries: [], checklistItems: [{ id: 1, active: 1, label: 'Review risk limits' }] };
const pnl = [21, 33, -15, 8, 0, -31, 26, 52, -19, 39];
const scores = [6, 7, 8, 7, 6, 5, 6, 7, 8, 9];
for (let i = 0; i < 32; i++) {
  const date = day(i - 31), symbol = i % 2 ? 'BTCUSDT' : 'ETHUSDT';
  if (i !== 14 && i !== 15) data.journals.push({ entry_date: date, mood_score: scores[i % 10], focus: [7, 8, 8, 7, 8, 6, 7][i % 7], energy: [7, 6, 7, 8, 7, 5, 6][i % 7],
    title: 'Market review', body: 'Reviewed execution and daily routines.', extra: '{}', mood_tags: '[]' });
  if (i % 7 !== 1) data.trades.push({ id: i + 1, symbol, status: 'closed', net_pnl: pnl[i % 10], source: 'paper',
    entry_date: date, exit_date: date, payload: { symbol, market_type: 'futures', side: 'LONG', entry_datetime: date + 'T09:00', exit_datetime: date + 'T11:00', actual_return_r: pnl[i % 10] / 25 } });
  for (let j = 0; j < 3; j++) data.tasks.push({ id: i * 3 + j + 1, task_date: date, text: ['Read trading plan', 'Record entries', 'Review the session'][j], done: i % 6 === 0 || j !== i % 4 ? 1 : 0 });
  data.checklistEntries.push({ entry_date: date, item_id: 1, status: i % 6 === 0 ? 'partial' : 'done' });
}
const last = day(0);
data.trades.push({ id: 45, symbol: 'SOLUSDT', status: 'closed', exit_date: last, net_pnl: -11, payload: { market_type: 'spot', exit_datetime: last + 'T12:00' } });

async function main() {
  const browser = await chromium.launch(process.env.DAYBOOK_BROWSER ? { executablePath: process.env.DAYBOOK_BROWSER } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.clock.setFixedTime(asOf);
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/api/access/status') return route.fulfill({ json: { enabled: false } });
      if (url.pathname === '/api/data') return route.fulfill({ json: data });
      if (url.pathname === '/api/sync-status') return route.fulfill({ json: { rev: 1 } });
      if (url.pathname === '/api/settings') { Object.assign(data.settings, route.request().postDataJSON()); return route.fulfill({ json: { ok: true } }); }
      const filename = path.resolve(web, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
      if (!filename.startsWith(web + path.sep)) return route.abort();
      try { await route.fulfill({ path: filename }); } catch { await route.fulfill({ status: 404, body: '' }); }
    });
    await page.goto(origin);
    const home = page.locator('.widget[data-w=chart_pnl]');
    const pnlRanges = ['24H', '1W', '1M', '3M', '6M', '1Y', 'All'];
    assert.deepEqual(await home.locator('[data-range]').allTextContents(), pnlRanges);
    await home.locator('[data-range="6M"]').click();
    assert.equal(await home.locator('[data-range="6M"]').getAttribute('aria-pressed'), 'true');
    const plot = home.locator('.plot-area');
    await plot.focus(); await plot.press('End');
    assert.match(await plot.getAttribute('aria-valuetext'), /Balance/);
    await plot.press('ArrowLeft'); assert.equal(await home.locator('.chart-detail').getAttribute('data-action'), 'edit-trade');
    await home.locator('[data-mode=daily]').click(); assert((await home.locator('.bar-r').count()) >= 20);
    await page.click('#eyeBtn'); await page.waitForFunction(()=>document.body.classList.contains('hide-money'));
    assert.equal(await home.locator('.ylab').first().evaluate(el => getComputedStyle(el).visibility), 'hidden');
    await page.click('#eyeBtn');
    await page.click('#sideNav [data-page=analytics]');
    await page.click('.analytics-page [data-market=spot]');
    assert.equal(await page.locator('.analysis-kpis b').first().innerText(), '0%');
    await page.click('.analytics-page [data-market=futures]');
    const mood = page.locator('[data-chart=analysis-mood]');
    await mood.locator('.plot-area').focus(); await mood.locator('.plot-area').press('End');
    assert.match(await mood.locator('.chart-tip').innerText(), /Mood/);
    assert.equal(await mood.locator('.chart-detail').getAttribute('data-date'), last);
    await mood.locator('.plot-area').press('Enter'); await page.waitForSelector('article.note');
    await page.click('#sideNav [data-page=analytics]');
    await page.locator('.analysis-day-link').first().click(); await page.waitForSelector('[role=dialog]');
    assert.match(await page.locator('.analysis-day').innerText(), /Market review[\s\S]*BTCUSDT[\s\S]*Review the session/);
    await page.click('.modal .close');
    await page.locator('.analysis-header').scrollIntoViewIfNeeded();
    if (process.env.DAYBOOK_ANALYTICS_SHOT) {
      await fs.mkdir(path.dirname(process.env.DAYBOOK_ANALYTICS_SHOT), { recursive: true });
      // Frame the charts and summary together; the record table continues below this viewport.
      await page.setViewportSize({ width: 1440, height: 1390 }); await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await page.screenshot({ path: process.env.DAYBOOK_ANALYTICS_SHOT });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('#langBtn');
    await page.waitForFunction(()=>document.documentElement.dir==='rtl');
    assert.deepEqual(await page.locator('.analytics-page [data-range]').allTextContents(), pnlRanges.slice(1));
    await page.click('.analytics-page [data-range="6M"]');
    const phone = page.locator('[data-chart=analysis-mood] .plot-area');
    await phone.scrollIntoViewIfNeeded();
    const box = await phone.boundingBox();
    await page.touchscreen.tap(box.x + box.width - 2, box.y + box.height * .45);
    assert(await page.locator('[data-chart=analysis-mood] .chart-tip').isVisible());
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1));
    assert.deepEqual(errors, []);
    console.log('PASS dashboard range, pointer/keyboard/touch inspection, privacy, market isolation, drilldowns, and mobile RTL');
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });

