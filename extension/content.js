(() => {
  "use strict";
  if (document.getElementById("chatgpt-sweep")) return;

  const host = document.createElement("div");
  host.id = "chatgpt-sweep";
  const root = host.attachShadow({ mode: "open" });
  const icon = (name) => {
    const paths = {
      sweep: '<path d="m4 8 4 4 8-8M4 17h16M14 10h6"/>',
      close: '<path d="m6 6 12 12M6 18 18 6"/>',
      search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
      trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>'
    };
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
  };

  root.innerHTML = `
    <style>
      :host { all:initial; font-family: -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; font-size:14px; color-scheme:light dark; }
      * { box-sizing:border-box; }
      [hidden] { display:none !important; }
      button,input { font:inherit; }
      button { cursor:pointer; }
      button:disabled { opacity:.42; cursor:default; }
      button:focus-visible,input:focus-visible,a:focus-visible { outline:2px solid #0d9488; outline-offset:3px; }
      .surface { --bg:#fff; --fg:#202123; --muted:#6b6b70; --line:#e7e7e9; --soft:#f6f6f7; --selected:#eff8f6; --accent:#0f766e; --danger:#c42b35; --danger-bg:#fff2f2; color:var(--fg); background:var(--bg); }
      .surface.dark { --bg:#242426; --fg:#f4f4f5; --muted:#a4a4ab; --line:#3a3a3e; --soft:#2c2c2f; --selected:#183b36; --accent:#62cbbc; --danger:#ff8c92; --danger-bg:#442a2d; }
      .launch { position:fixed; bottom:76px; left:16px; z-index:2147483645; display:flex; gap:9px; align-items:center; padding:11px 14px; border:1px solid var(--line); border-radius:12px; box-shadow:0 3px 14px #00000012; font-size:13px; font-weight:550; }
      .launch:hover { background:var(--soft); }
      dialog { width:min(600px,calc(100vw - 24px)); max-height:calc(100dvh - 40px); padding:0; margin:auto; border:1px solid var(--line); border-radius:18px; box-shadow:0 24px 100px #0004; overflow:hidden; font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; }
      dialog::backdrop { background:#0006; backdrop-filter:blur(3px); }
      .shell { display:flex; flex-direction:column; max-height:calc(100dvh - 42px); }
      header { display:flex; align-items:center; justify-content:space-between; padding:22px 24px 16px; gap:16px; }
      h1 { font-size:20px; letter-spacing:-.6px; font-weight:650; margin:0; }
      .subtitle { color:var(--muted); margin:3px 0 0; font-size:12px; }
      .icon-button { padding:7px; background:transparent; color:var(--muted); border:0; border-radius:7px; display:flex; }
      .icon-button:hover { background:var(--soft); color:var(--fg); }
      .search { margin:0 24px 12px; position:relative; }
      .search svg { position:absolute; left:12px; top:12px; color:var(--muted); pointer-events:none; }
      input[type=search] { width:100%; height:42px; border:1px solid var(--line); border-radius:9px; background:var(--soft); color:var(--fg); padding:9px 12px 9px 38px; outline-offset:1px; }
      input::placeholder { color:var(--muted); }
      .tools { padding:0 24px 12px; display:flex; align-items:center; justify-content:space-between; gap:10px; color:var(--muted); font-size:12px; }
      .all { display:flex; gap:10px; align-items:center; cursor:pointer; color:var(--fg); font-size:13px; }
      input[type=checkbox] { width:17px; height:17px; flex:none; margin:0; accent-color:var(--accent); cursor:pointer; }
      .list { overflow:auto; min-height:130px; max-height:390px; padding:0 12px; scrollbar-width:thin; }
      .row { display:flex; gap:12px; align-items:center; padding:11px 12px; border-radius:8px; cursor:pointer; min-height:56px; }
      .row:hover { background:var(--soft); }
      .row.selected { background:var(--selected); }
      .row-text { min-width:0; flex:1; }
      .title { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:13px; }
      .date { display:block; font-size:11px; color:var(--muted); margin-top:1px; }
      .open { color:var(--muted); text-decoration:none; padding:5px 8px; border-radius:5px; font-size:16px; }
      .open:hover { color:var(--fg); background:var(--line); }
      .empty { padding:44px 20px; text-align:center; color:var(--muted); font-size:13px; }
      .pagination { padding:10px 24px 14px; display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:12px; color:var(--muted); }
      .text-button { color:var(--fg); background:none; border:0; padding:3px 0; font-size:12px; text-decoration:underline; text-underline-offset:3px; }
      .notice { margin:0 24px 14px; font-size:12px; color:var(--muted); overflow-wrap:anywhere; }
      .notice.error { color:var(--danger); }
      footer { padding:16px 24px; border-top:1px solid var(--line); display:flex; align-items:center; justify-content:space-between; gap:12px; background:var(--bg); }
      .selection { font-size:12px; color:var(--muted); }
      .selection strong { color:var(--fg); font-weight:600; }
      .button { border:1px solid var(--line); border-radius:9px; padding:9px 14px; color:var(--fg); background:var(--bg); display:inline-flex; align-items:center; justify-content:center; gap:8px; font-size:13px; font-weight:550; min-height:38px; }
      .button:hover { background:var(--soft); }
      .danger { border-color:transparent; background:var(--danger-bg); color:var(--danger); }
      .danger:hover { filter:brightness(.95); background:var(--danger-bg); }
      .confirm { padding:0 24px 22px; overflow:auto; }
      .confirm p { margin:0 0 16px; font-size:13px; }
      .confirm-list { padding:0; margin:0; list-style:none; max-height:250px; overflow:auto; border-top:1px solid var(--line); }
      .confirm-list li { padding:9px 0; font-size:13px; border-bottom:1px solid var(--line); overflow-wrap:anywhere; }
      .actions { display:flex; gap:8px; }
      progress { display:block; width:100%; height:5px; accent-color:var(--accent); margin:16px 0; }
      .sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); border:0; }
      @media(max-width:480px) { header { padding:18px 16px 14px; } .search { margin-inline:16px; } .tools,.pagination,footer { padding-inline:16px; } .confirm { padding-inline:16px; } .notice { margin-inline:16px; } .hint { display:none; } .launch { bottom:76px; left:12px; } .actions { flex-wrap:wrap; justify-content:flex-end; } }
      @media(prefers-reduced-motion:no-preference) { dialog[open] { animation:enter .14s ease-out; } @keyframes enter { from { opacity:0; transform:translateY(6px); } } }
    </style>
    <button class="launch surface" type="button" title="Select and delete multiple conversations">${icon("sweep")} Sweep chats</button>
    <dialog class="surface" aria-labelledby="sweep-title" aria-describedby="sweep-subtitle">
      <div class="shell">
        <header><div><h1 id="sweep-title">Sweep chats</h1><p class="subtitle" id="sweep-subtitle">Select. Delete. Done.</p></div><button class="icon-button" id="close" aria-label="Close">${icon("close")}</button></header>
        <section id="browse">
          <div class="search">${icon("search")}<input type="search" id="query" aria-label="Search by title" placeholder="Search loaded chats…" autocomplete="off"></div>
          <div class="tools"><label class="all"><input type="checkbox" id="all"> <span id="all-label">Select all</span></label><span class="hint">Shift + click: select range</span></div>
        </section>
        <div class="list" id="list" role="group" aria-label="Conversations"></div>
        <div class="pagination" id="pagination"><span id="loaded"></span><button class="text-button" id="more">Load more</button></div>
        <section class="confirm" id="confirm" hidden><p id="warning"></p><ul class="confirm-list" id="confirm-list"></ul></section>
        <section class="confirm" id="progress-panel" hidden><p id="progress-text"></p><progress id="progress" value="0" max="1" aria-label="Deletion progress"></progress><span class="subtitle">You can stop after the current request finishes.</span></section>
        <p class="notice" id="notice" role="status" aria-live="polite" hidden></p>
        <footer><div class="selection" id="selection"></div><div class="actions"><button class="button" id="secondary" hidden></button><button class="button danger" id="delete" disabled>${icon("trash")}<span>Delete</span></button></div></footer>
      </div>
    </dialog>`;
  document.documentElement.append(host);
  const $ = (id) => root.getElementById(id);
  const dialog = root.querySelector("dialog");
  const launch = root.querySelector(".launch");
  const state = { client:null, items:[], selected:new Set(), total:null, offset:0, hasMore:false, loading:false, locked:false, generation:0, stage:"browse", anchor:null, snapshot:[], stopped:false, deleted:new Set(), query:"" };
  const dateFormat = new Intl.DateTimeFormat("en-US", { day:"numeric", month:"short", year:"numeric" });
  let returnFocus;

  function theme() {
    const html = document.documentElement;
    const scheme = getComputedStyle(html).colorScheme;
    const dark = html.classList.contains("dark") || html.dataset.theme === "dark" || (!html.classList.contains("light") && html.dataset.theme !== "light" && (scheme === "dark" || (scheme.includes("dark") && matchMedia("(prefers-color-scheme: dark)").matches)));
    dialog.classList.toggle("dark", dark);
    launch.classList.toggle("dark", dark);
  }
  theme();
  new MutationObserver(theme).observe(document.documentElement, { attributes:true, attributeFilter:["class","data-theme","style"] });
  const colorPreference = matchMedia("(prefers-color-scheme: dark)");
  colorPreference.addEventListener("change", theme);

  function notice(message = "", error = false) {
    $("notice").textContent = message;
    $("notice").hidden = !message;
    $("notice").classList.toggle("error", error);
  }
  function filtered() {
    const query = state.query.toLocaleLowerCase("en").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return state.items.filter(item => item.title.toLocaleLowerCase("en").normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(query));
  }
  function renderSelection() {
    const visible = filtered();
    const count = visible.reduce((n, item) => n + Number(state.selected.has(item.id)), 0);
    $("all").checked = visible.length > 0 && count === visible.length;
    $("all").indeterminate = count > 0 && count < visible.length;
    $("all").disabled = state.loading || state.locked || visible.length === 0;
    $("all-label").textContent = `Select all (${visible.length})`;
    $("selection").replaceChildren();
    const strong = document.createElement("strong");
    strong.textContent = String(state.selected.size);
    $("selection").append(strong, " selected");
    const hiddenCount = state.selected.size - count;
    if (hiddenCount) $("selection").append(` · ${hiddenCount} filtered out`);
    $("delete").disabled = state.loading || state.locked || !state.selected.size;
    $("query").disabled = state.loading || state.locked;
    $("secondary").hidden = !state.locked && !state.selected.size && !state.deleted.size && state.items.length > 0;
    $("secondary").textContent = state.locked ? "Reload list" : state.selected.size ? "Clear" : state.deleted.size ? "Refresh ChatGPT" : "Retry";
    $("secondary").disabled = state.loading;
    for (const row of $("list").querySelectorAll(".row")) {
      const checked = state.selected.has(row.dataset.id);
      row.classList.toggle("selected", checked);
      row.querySelector("input").checked = checked;
      row.querySelector("input").disabled = state.loading || state.locked;
    }
  }
  function renderList() {
    const items = filtered();
    const fragment = document.createDocumentFragment();
    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = state.loading ? "Loading conversations…" : state.query ? "No matching titles in loaded conversations." : "No conversations loaded.";
      fragment.append(empty);
    }
    for (const item of items) {
      const row = document.createElement("label");
      row.className = "row";
      row.dataset.id = item.id;
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.setAttribute("aria-label", `Select: ${item.title}`);
      checkbox.addEventListener("click", (event) => {
        const checked = checkbox.checked;
        const anchorIndex = items.findIndex(entry => entry.id === state.anchor);
        const index = items.findIndex(entry => entry.id === item.id);
        const range = event.shiftKey && anchorIndex !== -1 ? items.slice(Math.min(anchorIndex,index),Math.max(anchorIndex,index)+1) : [item];
        for (const entry of range) checked ? state.selected.add(entry.id) : state.selected.delete(entry.id);
        state.anchor = item.id;
        renderSelection();
      });
      const text = document.createElement("span");
      text.className = "row-text";
      const title = document.createElement("span");
      title.className = "title";
      title.textContent = item.title;
      title.title = item.title;
      const date = document.createElement("span");
      date.className = "date";
      date.textContent = item.updatedAt ? dateFormat.format(new Date(item.updatedAt)) : "Unknown date";
      text.append(title,date);
      const open = document.createElement("a");
      open.href = `/c/${encodeURIComponent(item.id)}`;
      open.target = "_blank";
      open.rel = "noopener noreferrer";
      open.className = "open";
      open.textContent = "↗";
      open.setAttribute("aria-label", `Open: ${item.title}`);
      open.addEventListener("click", event => event.stopPropagation());
      row.append(checkbox,text,open);
      fragment.append(row);
    }
    $("list").replaceChildren(fragment);
    $("loaded").textContent = `${state.items.length}${state.total !== null ? ` / ${state.total}` : ""} loaded`;
    $("more").hidden = !state.hasMore;
    $("more").disabled = state.loading || state.locked;
    $("more").textContent = state.loading ? "Loading…" : "Load more";
    renderSelection();
  }
  function stage(value) {
    state.stage = value;
    const browse = value === "browse";
    for (const id of ["browse","list","pagination"]) $(id).hidden = !browse;
    $("confirm").hidden = value !== "confirm";
    $("progress-panel").hidden = value !== "running";
    $("close").disabled = value === "running";
    $("delete").hidden = value === "running";
    $("sweep-title").textContent = value === "confirm" ? "Delete these conversations?" : value === "running" ? "Deleting conversations" : "Sweep chats";
    $("sweep-subtitle").textContent = value === "browse" ? "Select conversations to delete." : value === "confirm" ? "Review your selection before continuing." : "Keep this tab open.";
    if (browse) {
      $("delete").querySelector("span").textContent = "Delete";
      renderList();
    } else {
      $("secondary").hidden = false;
      $("secondary").disabled = false;
      $("secondary").textContent = value === "running" ? "Stop" : "Back";
      $("selection").textContent = `${state.snapshot.length} conversation${state.snapshot.length === 1 ? "" : "s"}`;
      $("delete").querySelector("span").textContent = "Delete permanently";
    }
  }
  async function loadMore() {
    if (state.loading || state.locked || state.stage !== "browse") return;
    const generation = state.generation;
    const client = state.client;
    state.loading = true;
    notice();
    renderList();
    try {
      const page = await client.listPage(state.offset,100);
      if (generation !== state.generation) return;
      const known = new Set(state.items.map(item => item.id));
      for (const item of page.items) {
        if (!known.has(item.id) && !state.deleted.has(item.id)) {
          known.add(item.id);
          state.items.push(item);
        }
      }
      state.offset = page.nextOffset;
      state.total = page.total;
      state.hasMore = page.hasMore;
      if (!state.items.length) notice("Your history is empty.");
    } catch (error) {
      if (generation !== state.generation) return;
      if (["auth","account_changed"].includes(error.code)) { state.locked = true; state.selected.clear(); }
      notice(error.message || "Unable to load conversations. Try again.", true);
    } finally {
      if (generation === state.generation) {
        state.loading = false;
        renderList();
      }
    }
  }
  async function openPanel() {
    if (dialog.open) { if (state.stage === "browse") $("query").focus(); return; }
    returnFocus = root.activeElement || document.activeElement;
    const generation = ++state.generation;
    state.client = new globalThis.SweepAPI.Client();
    Object.assign(state, { items:[], selected:new Set(), total:null, offset:0, hasMore:false, loading:false, locked:false, anchor:null, snapshot:[], query:"", deleted:new Set() });
    $("query").value = "";
    notice();
    stage("browse");
    theme();
    dialog.showModal();
    launch.hidden = true;
    await loadMore();
    if (dialog.open && generation === state.generation) $("query").focus();
  }
  function closePanel() {
    if (state.stage === "running") return;
    state.generation++;
    state.loading = false;
    dialog.close();
    launch.hidden = false;
    returnFocus?.focus();
    state.selected.clear();
    state.snapshot = [];
    state.items = [];
    state.client = null;
    $("list").replaceChildren();
    $("confirm-list").replaceChildren();
  }
  function confirmSelection() {
    if (!state.selected.size || state.loading || state.locked) return;
    state.snapshot = state.items.filter(item => state.selected.has(item.id)).map(item => ({...item}));
    notice();
    $("warning").textContent = `${state.snapshot.length} conversation${state.snapshot.length === 1 ? "" : "s"} will be permanently deleted. This action cannot be undone.`;
    const entries = state.snapshot.map(item => {
      const li = document.createElement("li");
      li.textContent = item.title;
      return li;
    });
    $("confirm-list").replaceChildren(...entries);
    stage("confirm");
    $("secondary").focus();
  }
  function updateProgress(done) {
    $("progress-text").textContent = `${done} / ${state.snapshot.length} conversation${state.snapshot.length === 1 ? "" : "s"} deleted`;
    $("progress").value = done;
    $("progress").max = state.snapshot.length;
  }
  async function deleteSelection() {
    if (state.stage !== "confirm") return;
    state.stopped = false;
    stage("running");
    updateProgress(0);
    notice();
    let done = 0;
    let failure = "";
    const onLeave = event => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", onLeave);
    try {
      for (const item of state.snapshot) {
        if (state.stopped) break;
        // Refresh identity before every mutation; never retry an uncertain deletion.
        await state.client.verifySession();
        if (state.stopped) break;
        await state.client.deleteChat(item.id);
        state.deleted.add(item.id);
        state.selected.delete(item.id);
        state.items = state.items.filter(entry => entry.id !== item.id);
        state.offset = Math.max(0,state.offset - 1);
        if (state.total !== null) state.total = Math.max(0,state.total - 1);
        done++;
        updateProgress(done);
        if (done < state.snapshot.length && !state.stopped) await new Promise(resolve => setTimeout(resolve,1200));
      }
    } catch (error) {
      failure = error.message || "Deletion was not confirmed. Reload the list to verify.";
      if (error.code === "rate_limit") failure += `${error.retryAfterMs ? ` Retry in ${Math.ceil(error.retryAfterMs / 1000)} s.` : ""} Batch stopped; no automatic retry.`;
    } finally {
      window.removeEventListener("beforeunload", onLeave);
      if (failure) { state.locked = true; state.selected.clear(); }
      stage("browse");
      notice(`${done} conversation${done === 1 ? "" : "s"} deleted.${failure ? ` ${failure}` : state.stopped ? " Batch stopped. Remaining items stay selected." : ""}${done ? " Refresh ChatGPT to update your sidebar." : ""}`, Boolean(failure));
      $("secondary").focus();
    }
  }
  function stop() {
    state.stopped = true;
    $("secondary").disabled = true;
    $("secondary").textContent = "Stopping…";
  }
  launch.addEventListener("click", openPanel);
  $("close").addEventListener("click", closePanel);
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    if (state.stage === "running") stop();
    else if (state.stage === "confirm") stage("browse");
    else closePanel();
  });
  $("query").addEventListener("input", event => { state.query = event.target.value.trim(); state.anchor = null; renderList(); });
  $("all").addEventListener("change", event => {
    for (const item of filtered()) event.target.checked ? state.selected.add(item.id) : state.selected.delete(item.id);
    renderSelection();
  });
  $("more").addEventListener("click", loadMore);
  $("delete").addEventListener("click", () => state.stage === "confirm" ? deleteSelection() : confirmSelection());
  $("secondary").addEventListener("click", async () => {
    if (state.stage === "running") return stop();
    if (state.stage === "confirm") { stage("browse"); $("query").focus(); return; }
    if (state.locked) {
      state.locked = false;
      state.items = []; state.selected.clear(); state.offset = 0; state.total = null; state.query = ""; $("query").value = "";
      state.client = new globalThis.SweepAPI.Client();
      await loadMore();
    } else if (state.selected.size) { state.selected.clear(); renderSelection(); }
    else if (state.deleted.size) {
      const currentId = location.pathname.match(/^\/c\/([^/]+)/)?.[1];
      if (state.deleted.has(currentId)) location.assign("/");
      else location.reload();
    } else await loadMore();
  });
  const webExtension = globalThis.browser ?? globalThis.chrome;
  if (webExtension?.runtime?.onMessage) {
    webExtension.runtime.onMessage.addListener(message => { if (message.type === "sweep:open") void openPanel(); });
  }
})();
