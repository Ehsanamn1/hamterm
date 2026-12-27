const ALLOWED_ORIGIN = "https://ehsanamn1.github.io";
const MAX_PENDING = 10;

function isTrustedSender(sender) {
  try {
    const url = new URL(sender.url || "");
    return url.origin === ALLOWED_ORIGIN && url.pathname.startsWith("/hamterm");
  } catch { return false; }
}
async function activeTab() {
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tabs[0] || null;
}
async function hasSitePermission(url) {
  try {
    const origin = new URL(url).origin;
    return await chrome.permissions.contains({ origins: [origin + "/*"] });
  } catch { return false; }
}
function extractPageContext() {
  const clean = (s, n = 1200) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);
  const allowedInputTypes = ["text","email","tel","search","url","number","date","datetime-local","month","week","time"];
  const fields = [...document.querySelectorAll("input,textarea,select")]
    .filter(el => el.tagName !== "INPUT" || allowedInputTypes.includes((el.type || "text").toLowerCase()))
    .slice(0, 40)
    .map(el => ({
      tag: el.tagName.toLowerCase(),
      type: el.type || "",
      name: clean(el.name, 100),
      id: clean(el.id, 100),
      label: clean(el.getAttribute("aria-label") || el.labels?.[0]?.innerText || "", 120),
      placeholder: clean(el.placeholder || "", 120),
      required: Boolean(el.required),
      disabled: Boolean(el.disabled),
    }));
  const links = [...document.querySelectorAll("a[href]")]
    .slice(0, 30)
    .map(a => ({ text: clean(a.innerText, 100), href: a.href }))
    .filter(a => a.text && /^https?:/.test(a.href));
  return {
    title: document.title,
    url: location.href,
    description: clean(document.querySelector('meta[name="description"]')?.content || "", 500),
    text: clean(document.body?.innerText || "", 10000),
    fields,
    links,
    capturedAt: new Date().toISOString(),
  };
}
function safeFields(fields) {
  if (!Array.isArray(fields) || fields.length < 1 || fields.length > 20) throw new Error("invalid_fields");
  return fields.map(field => {
    const key = String(field.key || field.name || field.id || field.label || "").trim().slice(0, 120);
    const value = String(field.value ?? "").slice(0, 1000);
    if (!key || !value) throw new Error("invalid_field");
    return { key, value };
  });
}
async function readPending() {
  const { pending = [] } = await chrome.storage.local.get("pending");
  return Array.isArray(pending) ? pending : [];
}
async function writePending(pending) {
  await chrome.storage.local.set({ pending: pending.slice(-MAX_PENDING) });
}
chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  if (!isTrustedSender(sender)) {
    sendResponse({ ok: false, error: "origin_not_allowed" });
    return;
  }
  (async () => {
    if (message?.action === "get_page_context") {
      const tab = await activeTab();
      if (!tab?.id || !tab.url || !/^https:/.test(tab.url)) return { ok: false, error: "no_https_active_tab" };
      if (!await hasSitePermission(tab.url)) return { ok: false, error: "permission_required", origin: new URL(tab.url).origin };
      const [result] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractPageContext });
      return { ok: true, context: result?.result || null };
    }
    if (message?.action === "stage_fill") {
      const tab = await activeTab();
      if (!tab?.id || !tab.url || !/^https:/.test(tab.url)) return { ok: false, error: "no_https_active_tab" };
      if (!await hasSitePermission(tab.url)) return { ok: false, error: "permission_required", origin: new URL(tab.url).origin };
      const fields = safeFields(message.fields);
      const pending = await readPending();
      const id = crypto.randomUUID();
      pending.push({ id, tabId: tab.id, origin: new URL(tab.url).origin, title: String(tab.title || "").slice(0, 160), fields, createdAt: new Date().toISOString() });
      await writePending(pending);
      return { ok: true, id, awaiting_user_approval: true };
    }
    return { ok: false, error: "unknown_action" };
  })().then(sendResponse).catch(error => sendResponse({ ok: false, error: String(error?.message || error) }));
  return true;
});
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    if (message?.type === "approve_fill") {
      const pending = await readPending();
      const item = pending.find(x => x.id === message.id);
      if (!item) return { ok: false, error: "request_not_found" };
      const tab = await chrome.tabs.get(item.tabId).catch(() => null);
      if (!tab?.url || new URL(tab.url).origin !== item.origin) return { ok: false, error: "tab_changed" };
      if (!await hasSitePermission(tab.url)) return { ok: false, error: "permission_revoked" };
      const [result] = await chrome.scripting.executeScript({
        target: { tabId: item.tabId },
        func: (fields) => {
          const clean = s => String(s || "").trim().toLowerCase();
          const all = [...document.querySelectorAll("input,textarea,select")];
          const changed = [], skipped = [];
          for (const field of fields) {
            const target = all.find(el => {
              const type = clean(el.type || "text");
              const allowedInputTypes = ["text","email","tel","search","url","number","date","datetime-local","month","week","time"];
              if (el.disabled || el.readOnly || !["INPUT","TEXTAREA","SELECT"].includes(el.tagName)) return false;
              if (el.tagName === "INPUT" && !allowedInputTypes.includes(type)) return false;
              return [el.name,el.id,el.getAttribute("aria-label"),el.placeholder,el.labels?.[0]?.innerText].some(v => clean(v) === clean(field.key));
            });
            if (!target) { skipped.push(field.key); continue; }
            if (target.tagName === "SELECT" && ![...target.options].some(o => o.value === field.value || clean(o.textContent) === clean(field.value))) { skipped.push(field.key); continue; }
            target.value = target.tagName === "SELECT"
              ? ([...target.options].find(o => o.value === field.value || clean(o.textContent) === clean(field.value))?.value || "")
              : field.value;
            target.dispatchEvent(new Event("input", { bubbles: true }));
            target.dispatchEvent(new Event("change", { bubbles: true }));
            changed.push(field.key);
          }
          return { changed, skipped, submitted: false };
        },
        args: [item.fields],
      });
      await writePending(pending.filter(x => x.id !== item.id));
      return { ok: true, result: result?.result || { changed: [], skipped: item.fields.map(x => x.key), submitted: false } };
    }
    if (message?.type === "reject_fill") {
      const pending = await readPending();
      await writePending(pending.filter(x => x.id !== message.id));
      return { ok: true };
    }
    return { ok: false, error: "unknown_action" };
  })().then(sendResponse).catch(error => sendResponse({ ok: false, error: String(error?.message || error) }));
  return true;
});
