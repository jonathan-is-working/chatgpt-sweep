const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Client, ApiError } = require('../extension/api.js');

const id = '12345678-1234-1234-1234-123456789abc';
const session = { accessToken: 'secret', user: { id: 'account-a' } };
const json = (body, status = 200, headers = {}) => ({ status, headers: new Headers(headers), json: async () => body });
function fixture(...responses) {
  const calls = [];
  const client = new Client({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    const response = responses.shift();
    if (response instanceof Error) throw response;
    return typeof response === 'function' ? response(url, options) : response;
  } });
  return { client, calls };
}
const rejects = (promise, code) => assert.rejects(promise, error => error instanceof ApiError && error.code === code);

test('fetch receives the global receiver required by native window.fetch', async () => {
  let receiver;
  const client = new Client({ fetchImpl: async function () {
    'use strict';
    receiver = this;
    assert.equal(this, globalThis);
    return json(session);
  } });
  assert.equal((await client.session()).accountId, 'account-a');
  assert.equal(receiver, globalThis);
});

test('session, listing and deletion send exact scoped requests and normalize data', async () => {
  const { client, calls } = fixture(json(session), json({ items: [
    { id, title: '<title>', update_time: 1700000000 },
    { id: 'other', title: null, create_time: '2024-01-01T00:00:00Z' }
  ], total: 3 }), json({ success: true }));
  assert.deepEqual(await client.listPage(0, 2), {
    items: [{ id, title: '<title>', updatedAt: '2023-11-14T22:13:20.000Z' },
      { id: 'other', title: 'Untitled', updatedAt: '2024-01-01T00:00:00.000Z' }],
    total: 3, hasMore: true, nextOffset: 2
  });
  assert.equal(await client.deleteChat(id), true);
  assert.deepEqual(calls.map(call => call.url), ['/api/auth/session', '/backend-api/conversations?offset=0&limit=2&order=updated', `/backend-api/conversation/${id}`]);
  for (const { options } of calls) {
    assert.equal(options.credentials, 'include');
    assert.equal(options.cache, 'no-store');
    assert.ok(options.signal instanceof AbortSignal);
  }
  assert.equal(calls[0].options.method, 'GET');
  assert.equal(calls[0].options.headers, undefined);
  assert.deepEqual(calls[1].options.headers, { Authorization: 'Bearer secret' });
  assert.equal(calls[2].options.method, 'PATCH');
  assert.deepEqual(calls[2].options.headers, { Authorization: 'Bearer secret', 'Content-Type': 'application/json' });
  assert.equal(calls[2].options.body, '{"is_visible":false}');
});

test('account identity falls back to account.id and JWT sub', async () => {
  for (const body of [ { accessToken: 'a', account: { id: 'acct' } },
    { accessToken: `x.${Buffer.from('{"sub":"acct"}').toString('base64url')}.x` } ]) {
    const { client } = fixture(json(body));
    assert.equal((await client.session()).accountId, 'acct');
  }
});

test('malformed sessions fail closed and never load conversations', async () => {
  for (const body of [null, [], {}, { accessToken: 'a' }, { user: { id: 'a' } }, { accessToken: 1, user: { id: 'a' } }]) {
    const { client, calls } = fixture(json(body));
    await rejects(client.listPage(), 'invalid_response');
    assert.equal(calls.length, 1);
    await rejects(client.deleteChat(id), 'auth');
  }
});

test('verification refreshes token and invalidates account changes', async () => {
  const other = { accessToken: 'b', user: { id: 'account-b' } };
  const { client, calls } = fixture(json(session), json({ ...session, accessToken: 'new' }), json(other), json(other));
  await client.session();
  assert.equal((await client.verifySession()).token, 'new');
  await rejects(client.verifySession(), 'account_changed');
  await rejects(client.deleteChat(id), 'auth');
  await rejects(client.verifySession(), 'account_changed');
  await rejects(client.deleteChat(id), 'auth');
  assert.equal(calls.length, 4);
});

test('auth invalidation retains the original account identity', async () => {
  for (const status of [401, 403]) {
    const other = { accessToken: 'b', user: { id: 'account-b' } };
    const { client, calls } = fixture(json(session), json({}, status), json(other), json(other));
    await client.session();
    await rejects(client.verifySession(), 'auth');
    await rejects(client.verifySession(), 'account_changed');
    await rejects(client.listPage(), 'account_changed');
    await rejects(client.deleteChat(id), 'auth');
    assert.deepEqual(calls.map(call => call.url), Array(4).fill('/api/auth/session'));
    const fresh = fixture(json(other));
    assert.equal((await fresh.client.session()).accountId, 'account-b');
  }
});

test('every page revalidates the session and prevents mixed-account pagination', async () => {
  const page = { items: [{ id }], total: 2 };
  const other = { accessToken: 'b', user: { id: 'account-b' } };
  const { client, calls } = fixture(json(session), json(page), json({ ...session, accessToken: 'new' }), json(page), json(other));
  await client.listPage(0, 1);
  await client.listPage(1, 1);
  await rejects(client.listPage(2, 1), 'account_changed');
  assert.deepEqual(calls.map(call => call.url), [
    '/api/auth/session', '/backend-api/conversations?offset=0&limit=1&order=updated',
    '/api/auth/session', '/backend-api/conversations?offset=1&limit=1&order=updated', '/api/auth/session'
  ]);
  assert.equal(calls[3].options.headers.Authorization, 'Bearer new');
  await rejects(client.deleteChat(id), 'auth');
});

test('bad IDs and inactive sessions never send a mutation', async () => {
  const { client, calls } = fixture();
  for (const value of ['', '../path', `${id}?a=b`, null, 2]) await rejects(client.deleteChat(value), 'invalid_id');
  await rejects(client.deleteChat(id), 'auth');
  await rejects(client.listPage(-1), 'invalid_input');
  assert.equal(calls.length, 0);
});

test('malformed lists are rejected', async () => {
  for (const body of [null, [], {}, { items: [], total: 1 }, { items: {}, total: 0 }, { items: [], total: -1 },
    { items: [{ title: 'x' }], total: 1 }, { items: [{ id, update_time: 'invalid' }], total: 1 }]) {
    const { client } = fixture(json(session), json(body));
    await rejects(client.listPage(), 'invalid_response');
  }
});

test('empty final pages are valid', async () => {
  const { client } = fixture(json(session), json({ items: [], total: 0 }));
  assert.deepEqual(await client.listPage(), { items: [], total: 0, hasMore: false, nextOffset: 0 });
});

test('auth failures clear active credentials', async () => {
  for (const status of [401, 403]) {
    const { client, calls } = fixture(json(session), json({}, status));
    await client.session();
    await assert.rejects(client.deleteChat(id), error => error.code === 'auth' && error.status === status);
    await rejects(client.deleteChat(id), 'auth');
    assert.equal(calls.length, 2);
  }
});

test('429 exposes retry delay and never retries mutations', async () => {
  const { client, calls } = fixture(json(session), json({}, 429, { 'Retry-After': '2' }));
  await client.session();
  await assert.rejects(client.deleteChat(id), error => error.code === 'rate_limit' && error.status === 429 && error.retryAfterMs === 2000);
  assert.equal(calls.length, 2);
  const date = new Date(Date.now() + 60000).toUTCString();
  const dated = fixture(json({}, 429, { 'Retry-After': date }));
  await assert.rejects(dated.client.session(), error => error.code === 'rate_limit' && error.retryAfterMs > 58000 && error.retryAfterMs <= 60000);
});

test('only explicit success or 204 confirms deletion', async () => {
  for (const body of [{ success: false }, {}, null, { success: 'true' }]) {
    const { client, calls } = fixture(json(session), json(body));
    await client.session();
    await rejects(client.deleteChat(id), 'invalid_response');
    assert.equal(calls.length, 2);
  }
  const { client } = fixture(json(session), { status: 204, json: () => { throw Error('Must not read 204'); } });
  await client.session();
  assert.equal(await client.deleteChat(id), true);
});

test('network and unreadable bodies fail without retry', async () => {
  for (const response of [new Error('offline'), { status: 200, json: async () => { throw new SyntaxError('bad json'); } }]) {
    const { client, calls } = fixture(json(session), response);
    await client.session();
    await rejects(client.deleteChat(id), 'network');
    assert.equal(calls.length, 2);
  }
  await rejects(fixture(json({}, 500)).client.session(), 'http');
});

test('timeouts cover fetch and response body even if mocks ignore abort', async () => {
  for (const bodyStalls of [false, true]) {
    let signal;
    const client = new Client({ timeoutMs: 15, fetchImpl: async (_, options) => {
      signal = options.signal;
      if (bodyStalls) return { status: 200, json: () => new Promise(() => {}) };
      return new Promise(() => {});
    } });
    await rejects(client.session(), 'timeout');
    assert.equal(signal.aborted, true);
    await rejects(client.deleteChat(id), 'auth');
  }
});
