const webExtension = globalThis.browser ?? globalThis.chrome;

webExtension.action.onClicked.addListener(async (tab) => {
  try {
    await webExtension.tabs.sendMessage(tab.id, { type: "sweep:open" });
  } catch {
    await webExtension.tabs.create({ url: "https://chatgpt.com/" });
  }
});
