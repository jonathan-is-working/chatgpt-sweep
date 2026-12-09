// Real MV3 extension, mock ChatGPT origin. Never contacts an authenticated account.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fsSync = require('node:fs');
const fs = require('node:fs/promises');
const os = require('node:os');
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const chat = (n, title) => ({ id: id(n), title, update_time: '2026-12-01T10:00:00Z' });
const fixtureHTML = `<!doctype html><html lang="en" class="light" style="color-scheme:light"><head><title>ChatGPT · local test</title></head><body style="font:14px system-ui;background:#f9f9f9;margin:0"><nav style="width:260px;padding:24px;box-sizing:border-box;height:100vh;background:#f1f1f1"><strong>ChatGPT</strong><p>New chat</p><p>Search chats</p><hr><p>Chats</p><p>Trip planning</p><p>Meeting notes</p></nav><main style="position:absolute;top:36%;left:44%"><h1>What can I help with?</h1></main></body></html>`;
async function main() {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'sweep-test-'));
  const extension = path.resolve(__dirname, '../extension');
  const executablePath = process.env.CHROMIUM_PATH || (fsSync.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  const context = await chromium.launchPersistentContext(profile, {
    executablePath, headless: true,
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, '--no-sandbox', ...(process.argv.includes('--inspect-ui') ? ['--remote-debugging-port=9339'] : [])],
    viewport: { width: 1280, height: 850 }
  });
  // Network disabled in addition to the allowlisted route mocks.
  await context.setOffline(true);
  let items, patchRequests, readOffsets, mode, account, sessionCount, inFlight, inFlightList;
  function reset() {
    items = [chat(1, 'Trip planning'), chat(2, 'Meeting notes'), chat(3, 'Recipe ideas'), chat(4, 'Café & résumé notes'), chat(5, '<img src=x onerror=alert(1)>')];
    patchRequests = []; readOffsets = []; mode = 'ok'; account = 'account-a'; sessionCount = 0; inFlight = null; inFlightList = null;
  }
  reset();
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname !== 'chatgpt.com') return route.abort();
    const json = (body, status = 200, headers = {}) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers });
    if (url.pathname === '/api/auth/session') { sessionCount++; return json({ accessToken: 'fixture-token', user: { id: account } }); }
    if (url.pathname === '/backend-api/conversations') {
      const offset = Number(url.searchParams.get('offset'));
      readOffsets.push(offset);
      if (mode === 'load-error') return json({}, 500);
      const pageItems = items.slice(offset, offset + 100);
      const pageTotal = items.length;
      if (mode === 'slow-list') { await new Promise(resolve => { inFlightList = resolve; }); return json({ items: pageItems, total: pageTotal }); }
      return json({ items: items.slice(offset, offset + 100), total: items.length });
    }
    if (url.pathname.startsWith('/backend-api/conversation/')) {
      assert.equal(request.method(), 'PATCH');
      assert.deepEqual(request.postDataJSON(), { is_visible: false });
      assert.equal(request.headers().authorization, 'Bearer fixture-token');
      const chatId = url.pathname.split('/').pop();
      patchRequests.push(chatId);
      if (mode === 'rate-limit') return json({}, 429, { 'Retry-After': '60' });
      if (mode === 'unknown') return json({ success: false });
      if (mode === 'slow') await new Promise(resolve => { inFlight = resolve; });
      items = items.filter(item => item.id !== chatId);
      return json({ success: true });
    }
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: fixtureHTML });
    return route.abort();
  });
  const page = context.pages()[0] || await context.newPage();
  page.on('pageerror', error => console.error('PAGE ERROR', error.message));
  const shadow = page.locator('#chatgpt-sweep');
  const button = name => shadow.getByRole('button', { name, exact: true });
  const selected = n => shadow.locator('#selection strong').filter({ hasText: new RegExp(`^${n}$`) });
  async function fresh() {
    await page.goto('https://chatgpt.com/');
    await button('Sweep chats').click();
    await shadow.locator('#query:not(:disabled)').waitFor();
  }
  async function confirm() { await button('Delete').click(); await shadow.getByRole('heading', { name: 'Delete these conversations?' }).waitFor(); }
  async function waitNotice(pattern) { await shadow.locator('#notice').filter({ hasText: pattern }).waitFor(); }
  try {
    await fresh();
    if (process.argv.includes('--inspect-ui')) {
      console.log(`INSPECT_READY pid=${process.pid} cdp=9339`);
      await new Promise(resolve => process.once('SIGTERM', resolve));
      return;
    }
    assert.equal(await shadow.locator('.row').count(), 5, JSON.stringify({ notice: await shadow.locator('#notice').textContent(), sessionCount, readOffsets }));
    assert.equal(await shadow.locator('.row img').count(), 0, 'titles must be text');
    // Keyboard selection and shift range.
    await shadow.getByRole('checkbox', { name: 'Select: Trip planning', exact: true }).focus();
    await page.keyboard.press('Space');
    await shadow.getByRole('checkbox', { name: 'Select: Recipe ideas', exact: true }).click({ modifiers: ['Shift'] });
    await selected(3).waitFor();
    await confirm();
    assert.equal(await shadow.locator('#confirm-list li').count(), 3);
    await button('Back').click();
    assert.equal(patchRequests.length, 0, 'cancel never mutates');
    // Filter scope and hidden selection count (accent-insensitive search).
    await shadow.getByRole('searchbox').fill('resume');
    assert.equal(await shadow.locator('.row').count(), 1);
    await shadow.locator('#all').check();
    await selected(4).waitFor();
    assert.match(await shadow.locator('#selection').innerText(), /3 filtered out/);
    await button('Clear').click();
    await shadow.locator('#all').check();
    await confirm();
    assert.equal(await shadow.locator('#confirm-list li').count(), 1);
    await button('Delete permanently').click();
    await waitNotice(/1 conversation deleted/);
    assert.deepEqual(patchRequests, [id(4)]);
    assert.equal(items.length, 4);
    console.log('PASS keyboard selection, Shift+click, filter, confirm, cancel, and targeted deletion');
    // Full pagination and deletion offset adjustment.
    reset(); items = Array.from({ length: 105 }, (_, n) => chat(n + 1, `Conversation ${n + 1}`));
    await fresh();
    assert.match(await shadow.locator('#loaded').innerText(), /^100 \/ 105/);
    await shadow.getByRole('checkbox', { name: 'Select: Conversation 1', exact: true }).check();
    await confirm(); await button('Delete permanently').click(); await waitNotice(/1 conversation deleted/);
    await button('Load more').click();
    await shadow.locator('#loaded').filter({ hasText: '104 / 104' }).waitFor();
    assert.deepEqual(readOffsets, [0, 99]);
    assert.equal(await shadow.locator('.row').count(), 104);
    console.log('PASS pagination after deletion without skipping items');
    // 429/unknown responses stop and force a reload.
    for (const failure of ['rate-limit', 'unknown']) {
      reset(); await fresh(); mode = failure;
      await shadow.locator('#all').check(); await confirm(); await button('Delete permanently').click();
      await waitNotice(/0 conversations deleted/);
      assert.equal(patchRequests.length, 1);
      assert.equal(await button('Delete').isDisabled(), true);
      assert.equal(await shadow.locator('.row input:enabled').count(), 0);
      mode = 'ok'; await button('Reload list').click();
      await shadow.locator('#all:not(:disabled)').waitFor();
      console.log(`PASS fail-closed stop without retry: ${failure}`);
    }
    // Account switch blocks mutation.
    reset(); await fresh(); await shadow.locator('#all').check(); await confirm(); account = 'account-b';
    await button('Delete permanently').click(); await waitNotice(/ChatGPT account changed/);
    assert.equal(patchRequests.length, 0);
    console.log('PASS account switch blocks all mutations');
    // Stop waits for the current response and preserves remaining selection.
    reset(); await fresh(); mode = 'slow'; await shadow.locator('#all').check(); await confirm();
    await button('Delete permanently').click();
    await page.waitForFunction(() => true);
    for (let i = 0; !inFlight && i < 100; i++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok(inFlight, 'mock mutation started');
    await button('Stop').click(); inFlight();
    await waitNotice(/Batch stopped/);
    assert.equal(patchRequests.length, 1); await selected(4).waitFor();
    console.log('PASS batch stop after in-flight request');
    // Initial failure recovery and keyboard escape.
    reset(); mode = 'load-error'; await fresh(); await waitNotice(/rejected the request/);
    mode = 'ok'; await button('Retry').click(); await shadow.locator('.row').first().waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await shadow.locator('dialog').evaluate(el => el.open), false);
    console.log('PASS load failure recovery and Escape close');
    // Duplicated server entries cannot become duplicated destructive requests.
    reset(); items = [chat(1, 'Duplicate'), chat(1, 'Duplicate'), chat(2, 'Unique')]; await fresh();
    assert.equal(await shadow.locator('.row').count(), 2);
    await shadow.locator('#all').check(); await confirm();
    assert.equal(await shadow.locator('#confirm-list li').count(), 2);
    await button('Back').click();
    console.log('PASS deduplication before confirmation');
    // A close/reopen invalidates an older in-flight page result.
    reset(); mode = 'slow-list'; await page.goto('https://chatgpt.com/'); await button('Sweep chats').click();
    for (let i = 0; !inFlightList && i < 100; i++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok(inFlightList, 'mock list started');
    const releaseOld = inFlightList;
    await button('Close').click();
    assert.equal(await shadow.locator('dialog').evaluate(el => el.open), false);
    mode = 'ok'; items = [chat(10, 'Fresh list')];
    await button('Sweep chats').click(); await shadow.locator('#query:not(:disabled)').waitFor();
    releaseOld();
    await page.waitForLoadState('domcontentloaded');
    assert.equal(await shadow.locator('.row').count(), 1);
    assert.equal(await shadow.locator('.title').innerText(), 'Fresh list');
    console.log('PASS close while loading and stale result rejection');
    // Real UI screenshot and narrow/dark layout checks.
    reset(); items[3].title = 'Reading summary'; items[4].title = 'Newsletter draft'; await fresh();
    await shadow.getByRole('checkbox', { name: 'Select: Trip planning', exact: true }).check();
    await fs.mkdir(path.resolve(__dirname, '../artifacts'), { recursive: true });
    await page.screenshot({ path: path.resolve(__dirname, '../artifacts/sweep-light.png') });
    await page.evaluate(() => { document.documentElement.className = 'dark'; document.documentElement.style.colorScheme = 'dark'; });
    await page.setViewportSize({ width: 390, height: 750 });
    assert.equal(await shadow.locator('dialog').evaluate(el => el.scrollWidth <= el.clientWidth), true);
    await page.screenshot({ path: path.resolve(__dirname, '../artifacts/sweep-mobile-dark.png') });
    console.log('PASS real MV3 extension, light/dark themes, and 390px layout');
  } finally { await context.close(); await fs.rm(profile, { recursive: true, force: true }); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
