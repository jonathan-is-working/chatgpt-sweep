# Contributing to ChatGPT Sweep

Thanks for your interest in contributing!

## Local Verification

Prerequisites: **Node.js 20+** and **Python 3**.

```sh
npm ci
npm run check         # Syntax check for extension scripts
npm test              # Unit tests for the API client
npm run test:browser  # Real MV3 Chromium E2E tests with mocked ChatGPT origin
npm run pack          # Build Chrome and Firefox unpacked directories and ZIPs
```

Chromium E2E tests use `/usr/bin/chromium` when present, or Playwright's bundled Chromium (`npx playwright install chromium`). Set `CHROMIUM_PATH` to point to a specific binary.

### Firefox Testing

To test the packaged Firefox extension (`dist/firefox`) against an isolated Firefox profile started with `web-ext run`:

```sh
npm run pack:firefox
node tests/firefox.cjs "ws://127.0.0.1:9449/session?devtools=<PORT>"
```

Never point automated tests at a personal browser profile or an authenticated ChatGPT account.

## Architectural & Safety Invariants

Keep these invariants intact across all changes:

1. **Zero external network calls or persistence**: Communicate only with the active tab's ChatGPT origin (`chatgpt.com` / `chat.openai.com`). Keep titles, IDs, and session tokens strictly in memory - no `localStorage`, `chrome.storage`, analytics, or remote code.
2. **Isolated execution & styling**: Run the API client inside the extension's isolated world and render the entire UI inside a Shadow DOM (`#chatgpt-sweep`) so page styles never leak.
3. **Fail-closed mutations**:
   - Re-verify `/api/auth/session` before every page fetch and every `PATCH /backend-api/conversation/{id}` deletion.
   - Lock the batch immediately if the account identity changes, authentication fails (`401`/`403`), rate limiting triggers (`429`), or the server returns anything other than `204` or `{ "success": true }`.
   - Never auto-retry uncertain or failed deletions.
   - Keep deletions sequential with at least a `1200 ms` delay between requests.
4. **Safe DOM rendering**: Always render server-supplied titles with `textContent` - never interpolate untrusted text into HTML.
5. **Cross-browser parity**: `extension/` is the single source of truth; `scripts/pack.py` generates both `dist/chrome` and `dist/firefox` (with Gecko `background.scripts` and `data_collection_permissions`). Keep `background.js` and `content.js` compatible with both `browser` and `chrome` namespaces.

## Reporting Issues

When opening an issue, include:

- Browser name and version (Chrome, Brave, Edge, or Firefox 140+)
- Steps to reproduce and expected vs. actual behavior
- Any console error message (strip tokens or personal conversation titles before pasting)

## License

By contributing, you agree that your contributions are licensed under the project's terms (MIT OR Apache-2.0).
