<div align="center">

# 🧹 ChatGPT Sweep

**Bulk-select and delete ChatGPT conversations directly inside your browser.**
_No extra accounts, no saved data, works in Chrome, Brave, Edge, and Firefox._

[![CI](https://img.shields.io/github/actions/workflow/status/jonathan-is-working/chatgpt-sweep/ci.yml?branch=main&style=for-the-badge&logo=githubactions&logoColor=white&label=CI)](https://github.com/jonathan-is-working/chatgpt-sweep/actions/workflows/ci.yml)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-0f766e?style=for-the-badge&logo=googlechrome&logoColor=white)](extension/manifest.json)
[![Firefox 140+](https://img.shields.io/badge/Firefox-140%2B-FF7139?style=for-the-badge&logo=firefox&logoColor=white)](scripts/pack.py)
[![License](https://img.shields.io/badge/License-MIT%20%2F%20Apache--2.0-blue?style=for-the-badge)](#-license)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen?style=for-the-badge)](CONTRIBUTING.md)

<p align="center">
  <a href="#-preview">Preview</a> •
  <a href="#-features">Features</a> •
  <a href="#-quick-start">Quick Start</a> •
  <a href="#%EF%B8%8F-commands">Commands</a> •
  <a href="#-contributing">Contributing</a> •
  <a href="#-license">License</a>
</p>

</div>

---

## 🖼️ Preview

<div align="center">
  <table>
    <tr>
      <td align="center" valign="middle">
        <img src="assets/screenshots/sweep-light.png" alt="Sweep desktop light mode" width="520" />
        <br />
        <sub>Desktop - Light theme</sub>
      </td>
      <td align="center" valign="middle">
        <img src="assets/screenshots/sweep-mobile-dark.png" alt="Sweep mobile dark mode" width="220" />
        <br />
        <sub>Mobile - Dark theme</sub>
      </td>
    </tr>
  </table>
</div>

---

## ✨ Features

- **Multi-select & range pick** - Select conversations one by one, select all visible results, or use `Shift + click` for a range.
- **Instant title search** - Filter loaded chats by title without worrying about case or accents.
- **Review before deleting** - Check the exact list of titles before confirming, open any chat in a new tab, or stop mid-batch.
- **Safe batch deletion** - Stops automatically if your session expires, your account changes, or ChatGPT rate-limits requests.
- **Private by design** - Runs locally in your browser with no external servers, no tracking, and no stored history.

---

## 🚀 Quick Start

**Prerequisites:** Node.js 20+ and Python 3 (only needed to package or run tests; the extension itself has zero runtime dependencies).

```sh
git clone https://github.com/jonathan-is-working/chatgpt-sweep.git
cd chatgpt-sweep
python3 scripts/pack.py
```

### Chrome, Brave & Edge

1. Open `chrome://extensions` (or `brave://extensions`, `edge://extensions`) and enable **Developer mode**.
2. Click **Load unpacked** and select the `extension/` folder (or `dist/chrome/`).
3. Reload your signed-in **https://chatgpt.com** tab and click **Sweep chats** in the bottom-left corner or the toolbar icon.

### Firefox (140+)

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and select `dist/firefox/manifest.json`.
3. Reload your ChatGPT tab and click **Sweep chats**.

> [!NOTE]
> Deletions are permanent and use ChatGPT's undocumented internal API, which may change over time. Archived chats are not included, and ChatGPT's sidebar updates when you click **Refresh ChatGPT**.

---

## ⌨️ Commands

| Command | Description |
| :--- | :--- |
| `npm run check` | Syntax-check all extension scripts |
| `npm test` | Run unit tests for the API client |
| `npm run test:browser` | Run offline Chromium E2E tests and regenerate screenshots |
| `npm run pack` | Build `dist/chrome`, `dist/firefox`, and both ZIP archives |
| `npm run pack:firefox` | Build only the Firefox package and ZIP |

---

## 🤝 Contributing

Issues and pull requests are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for local checks, Firefox testing, and safety invariants.

---

## 📜 License

Dual-licensed under [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.

Inspired by the workflow of [johnvouros/ChatGPT-bulk-delete-chats](https://github.com/johnvouros/ChatGPT-bulk-delete-chats); written independently from scratch with no shared code.

<div align="center">
  <sub>Works on chatgpt.com and chat.openai.com in Chrome, Brave, Edge, and Firefox 140+.</sub>
</div>
