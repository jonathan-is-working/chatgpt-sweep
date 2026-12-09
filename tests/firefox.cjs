// Run against an isolated Firefox launched by web-ext with this extension loaded.
// Example: node tests/firefox.cjs 'ws://127.0.0.1:9449/session?devtools=41437'
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const endpoint = process.argv[2];
if (!endpoint || !/^ws:\/\/127\.0\.0\.1:\d+\/session\?devtools=\d+$/.test(endpoint)) {
  throw new Error('Provide the isolated Firefox BiDi URL with its web-ext DevTools port.');
}
function browser(...args) {
  const result = spawnSync('npx', ['--yes', 'agent-browser', '--session', 'sweep-firefox', '--engine', 'firefox', '--cdp', endpoint, ...args], { encoding: 'utf8', timeout: 45000 });
  if (result.status !== 0) throw new Error(result.stderr + '\n' + result.stdout);
  return result.stdout;
}
const origin = 'https://chatgpt.com';
const id = '00000000-0000-4000-8000-000000000001';
const id2 = '00000000-0000-4000-8000-000000000002';
// Firefox offline mode stops navigation before mock response interception.
// Specific mock routes precede the document route and a blanket block; the profile has no real session.
browser('set', 'offline', 'off');
browser('network', 'unroute');
browser('network', 'route', `${origin}/api/auth/session`, '--body', JSON.stringify({ accessToken: 'fixture-token', user: { id: 'fixture-account' } }));
browser('network', 'route', `${origin}/backend-api/conversations*`, '--body', JSON.stringify({
  items: [
    { id, title: 'Trip planning', update_time: '2026-12-01T10:00:00Z' },
    { id: id2, title: 'Meeting notes', update_time: '2026-12-01T10:00:00Z' }
  ],
  total: 2
}));
browser('network', 'route', `${origin}/backend-api/conversation/*`, '--body', '{"success":true}');
browser('network', 'route', `${origin}/`, '--body', '<!doctype html><html lang="en"><head><title>Sweep · Firefox local test</title></head><body><h1>ChatGPT · local test</h1></body></html>');
browser('network', 'route', '*', '--abort');
browser('open', origin + '/');
browser('find', 'role', 'button', 'click', '--name', 'Sweep chats');
browser('wait', '--fn', "document.getElementById('chatgpt-sweep')?.shadowRoot.querySelectorAll('.row').length === 2");
let snapshot = browser('snapshot', '-i');
assert.match(snapshot, /Select: Trip planning/);
assert.match(snapshot, /Select: Meeting notes/);
browser('find', 'role', 'checkbox', 'check', '--name', 'Select: Trip planning');
browser('find', 'role', 'button', 'click', '--name', 'Delete', '--exact');
browser('wait', '--fn', "document.getElementById('chatgpt-sweep').shadowRoot.getElementById('confirm').hidden === false");
snapshot = browser('snapshot');
assert.match(snapshot, /1 conversation will be permanently deleted/);
assert.match(snapshot, /Trip planning/);
assert.doesNotMatch(snapshot, /Meeting notes/);
browser('find', 'role', 'button', 'click', '--name', 'Back');
browser('find', 'role', 'button', 'click', '--name', 'Delete', '--exact');
browser('find', 'role', 'button', 'click', '--name', 'Delete permanently', '--exact');
browser('wait', '--fn', "document.getElementById('chatgpt-sweep').shadowRoot.getElementById('notice').textContent.includes('1 conversation deleted')");
snapshot = browser('snapshot');
assert.match(snapshot, /1 conversation deleted/);
assert.match(snapshot, /Meeting notes/);
assert.doesNotMatch(snapshot, /Select: Trip planning/);
console.log('PASS real Firefox: extension loaded, isolated-world fetch, list, selection, confirmation, back, and mocked deletion.');
