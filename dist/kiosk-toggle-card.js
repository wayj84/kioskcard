/*
 * Kiosk Toggle Card for Home Assistant
 * A button that hides/shows the top bar and sidebar on THIS device only.
 * State is kept in the browser's localStorage, so every device is independent.
 *
 * v1.0.1: the sidebar is now hidden with CSS only. The card no longer changes
 * Home Assistant's own "Always hide the sidebar" setting.
 */

const VERSION = "1.1.0";
const KEY_ENABLED = "kiosk-toggle:enabled";
const KEY_OPTIONS = "kiosk-toggle:options";
const KEY_PREV_DOCK = "kiosk-toggle:prevDock"; // left over from v1.0.0
const STYLE_ID = "kiosk-toggle-style";

// Injected into hui-root's shadow root (the dashboard's top bar lives here).
const HEADER_CSS = `
  .header, .toolbar, app-header, app-toolbar, ha-top-app-bar, ha-top-app-bar-fixed {
    display: none !important;
  }
  :host { --header-height: 0px !important; }
  #view, hui-view-container {
    padding-top: env(safe-area-inset-top) !important;
    margin-top: 0 !important;
    min-height: 100vh !important;
  }
`;

// Injected into home-assistant-main's shadow root (the sidebar lives here).
const SIDEBAR_CSS = `
  :host, ha-drawer {
    --mdc-drawer-width: 0px !important;
    --app-drawer-width: 0px !important;
    --ha-sidebar-width: 0px !important;
  }
  ha-sidebar { display: none !important; }
  partial-panel-resolver { --mdc-top-app-bar-width: 100% !important; }
`;

// Injected into ha-drawer's shadow root (HA 2026+ sidebar shell).
const DRAWER_CSS = `
  .sidebar-shell { display: none !important; }
  .app-content { padding-inline-start: 0px !important; }
`;

// ---------- storage helpers ----------
function lsGet(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : JSON.parse(v);
  } catch (e) {
    return fallback;
  }
}
function lsSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    /* storage unavailable: ignore */
  }
}
function lsRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch (e) {
    /* ignore */
  }
}

// In-memory state is the source of truth; localStorage only remembers it across
// reloads. If storage is full (other cards can fill it), the toggle still works.
const state = {
  enabled: lsGet(KEY_ENABLED, false) === true,
  options: Object.assign({ hide_header: true, hide_sidebar: true }, lsGet(KEY_OPTIONS, {})),
};
const isEnabled = () => state.enabled;
const getOptions = () => state.options;

function persist(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn(
      "kiosk-toggle-card: could not save setting (browser storage is probably full). " +
        "Kiosk mode still works, but won't be remembered after a reload.",
      e
    );
  }
}

// ---------- DOM helpers ----------
const haRoot = () => document.querySelector("home-assistant");

// Search through nested shadow roots for the first element matching selector.
function deepFind(root, selector, depth = 0) {
  if (!root || depth > 15) return null;
  const direct = root.querySelector ? root.querySelector(selector) : null;
  if (direct) return direct;
  const all = root.querySelectorAll ? root.querySelectorAll("*") : [];
  for (const el of all) {
    if (el.shadowRoot) {
      const found = deepFind(el.shadowRoot, selector, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

function findMain() {
  const ha = haRoot();
  return ha && ha.shadowRoot ? deepFind(ha.shadowRoot, "home-assistant-main") : null;
}
function findHuiRoot() {
  const ha = haRoot();
  return ha && ha.shadowRoot ? deepFind(ha.shadowRoot, "hui-root") : null;
}

function setStyle(host, css, on) {
  if (!host || !host.shadowRoot) return false;
  const existing = host.shadowRoot.getElementById(STYLE_ID);
  if (on && !existing) {
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = css;
    host.shadowRoot.appendChild(style);
  } else if (!on && existing) {
    existing.remove();
  }
  return true;
}

// Re-applied on a timer because HA rebuilds these elements on navigation/reload.
function applyState() {
  const on = isEnabled();
  const opts = getOptions();
  setStyle(findHuiRoot(), HEADER_CSS, on && opts.hide_header);
  const main = findMain();
  setStyle(main, SIDEBAR_CSS, on && opts.hide_sidebar);
  const drawer = main && main.shadowRoot ? main.shadowRoot.querySelector("ha-drawer") : null;
  setStyle(drawer, DRAWER_CSS, on && opts.hide_sidebar);
}

// One-off repair for v1.0.0, which switched HA's "Always hide the sidebar" on.
function repairOldSidebarSetting() {
  const prev = lsGet(KEY_PREV_DOCK, null);
  if (prev === null) return;
  const ha = haRoot();
  if (!ha || !ha.hass) return; // try again on the next tick
  const dock = prev === "always_hidden" ? "docked" : prev || "docked";
  ha.dispatchEvent(
    new CustomEvent("hass-dock-sidebar", { detail: { dock }, bubbles: true, composed: true })
  );
  lsRemove(KEY_PREV_DOCK);
}

function setKiosk(on, opts) {
  if (on) {
    state.options = Object.assign({ hide_header: true, hide_sidebar: true }, opts);
    persist(KEY_OPTIONS, state.options);
  }
  state.enabled = on;
  persist(KEY_ENABLED, on);
  applyState();
  window.dispatchEvent(new CustomEvent("kiosk-toggle-changed"));
}

// ---------- floating corner button (every dashboard view) ----------
const KEY_FLOATING = "kiosk-toggle:floating";
let floatingEnabled = lsGet(KEY_FLOATING, true) !== false;
let floatBtn = null;

function buildFloatingButton() {
  const host = document.createElement("div");
  host.id = "kiosk-toggle-float";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      :host {
        position: fixed; right: 12px;
        bottom: calc(12px + env(safe-area-inset-bottom));
        z-index: 7; display: block;
      }
      button {
        width: 36px; height: 36px; border-radius: 50%;
        border: none; padding: 0; margin: 0; cursor: pointer;
        display: flex; align-items: center; justify-content: center;
        background: var(--card-background-color, #fff);
        color: var(--primary-text-color, #222);
        box-shadow: 0 2px 8px rgba(0,0,0,.3);
        opacity: 0; transition: opacity .2s ease;
        -webkit-tap-highlight-color: transparent;
      }
      button:hover, button:focus-visible { opacity: 0.9; }
      /* touch screens have no hover: keep it faintly visible */
      @media (hover: none) { button { opacity: 0.18; } }
      ha-icon { --mdc-icon-size: 20px; pointer-events: none; }
    </style>
    <button type="button" aria-label="Toggle kiosk mode" title="Toggle kiosk mode">
      <ha-icon></ha-icon>
    </button>`;
  root.querySelector("button").addEventListener("click", (e) => {
    e.stopPropagation();
    setKiosk(!isEnabled(), getOptions());
  });
  document.body.appendChild(host);
  return host;
}

function updateFloating() {
  const onDashboard = !!findHuiRoot();
  if (!floatingEnabled || !onDashboard) {
    if (floatBtn) floatBtn.style.display = "none";
    return;
  }
  if (!floatBtn || !floatBtn.isConnected) floatBtn = buildFloatingButton();
  floatBtn.style.display = "";
  const icon = floatBtn.shadowRoot.querySelector("ha-icon");
  const want = isEnabled() ? "mdi:fullscreen-exit" : "mdi:fullscreen";
  if (icon.getAttribute("icon") !== want) icon.setAttribute("icon", want);
}

// Global watcher: runs on every page because the resource is loaded globally.
if (!window.__kioskToggleWatcher) {
  window.__kioskToggleWatcher = setInterval(() => {
    repairOldSidebarSetting();
    applyState();
    updateFloating();
  }, 500);
  window.addEventListener("location-changed", () =>
    setTimeout(() => {
      applyState();
      updateFloating();
    }, 50)
  );
  window.addEventListener("kiosk-toggle-changed", updateFloating);
  applyState();
}

// Console helpers: kioskToggle.off(), kioskToggle.on(), kioskToggle.debug()
window.kioskToggle = {
  on: () => setKiosk(true, getOptions()),
  off: () => setKiosk(false, getOptions()),
  // kioskToggle.floating(false) hides the corner button on this device
  floating: (on = true) => {
    floatingEnabled = !!on;
    persist(KEY_FLOATING, floatingEnabled);
    updateFloating();
  },
  debug: () => {
    const hui = findHuiRoot();
    const main = findMain();
    const info = {
      version: VERSION,
      enabled: isEnabled(),
      options: getOptions(),
      foundHomeAssistantMain: !!main,
      foundHuiRoot: !!hui,
      huiRootHeaderClasses: hui && hui.shadowRoot
        ? Array.from(hui.shadowRoot.children).map((c) => `${c.tagName.toLowerCase()}.${c.className}`)
        : null,
      mainChildren: main && main.shadowRoot
        ? Array.from(main.shadowRoot.children).map((c) => c.tagName.toLowerCase())
        : null,
    };
    console.log("kiosk-toggle debug", info);
    return info;
  },
};

// ---------- the card ----------
class KioskToggleCard extends HTMLElement {
  setConfig(config) {
    this._config = Object.assign(
      {
        name: "Kiosk mode",
        icon_on: "mdi:fullscreen-exit",
        icon_off: "mdi:fullscreen",
        hide_header: true,
        hide_sidebar: true,
      },
      config || {}
    );
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
  }

  connectedCallback() {
    this._onChange = () => this._render();
    window.addEventListener("kiosk-toggle-changed", this._onChange);
    this._render();
  }

  disconnectedCallback() {
    window.removeEventListener("kiosk-toggle-changed", this._onChange);
  }

  _toggle() {
    setKiosk(!isEnabled(), {
      hide_header: this._config.hide_header !== false,
      hide_sidebar: this._config.hide_sidebar !== false,
    });
  }

  _render() {
    if (!this._config) return;
    const on = isEnabled();
    if (!this._card) {
      this._card = document.createElement("ha-card");
      this._card.setAttribute("role", "button");
      this._card.tabIndex = 0;
      this._card.addEventListener("click", () => this._toggle());
      this._card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          this._toggle();
        }
      });
      const style = document.createElement("style");
      style.textContent = `
        ha-card {
          cursor: pointer; display: flex; flex-direction: column;
          align-items: center; justify-content: center;
          padding: 16px 8px; gap: 8px; user-select: none;
        }
        ha-icon { --mdc-icon-size: 40px; color: var(--state-icon-color); }
        ha-card.on ha-icon { color: var(--state-active-color, var(--primary-color)); }
        .name { font-size: 14px; }
      `;
      this._icon = document.createElement("ha-icon");
      this._name = document.createElement("div");
      this._name.className = "name";
      this._card.append(this._icon, this._name);
      this.append(style, this._card);
    }
    this._card.classList.toggle("on", on);
    this._icon.setAttribute("icon", on ? this._config.icon_on : this._config.icon_off);
    this._name.textContent = this._config.name;
    this._card.setAttribute("aria-pressed", on ? "true" : "false");
  }

  getCardSize() {
    return 2;
  }

  static getStubConfig() {
    return { name: "Kiosk mode" };
  }
}

if (!customElements.get("kiosk-toggle-card")) {
  customElements.define("kiosk-toggle-card", KioskToggleCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "kiosk-toggle-card",
    name: "Kiosk Toggle Card",
    description: "Hide/show the top bar and sidebar on this device only.",
  });
  console.info(`%c KIOSK-TOGGLE-CARD %c v${VERSION} `, "background:#03a9f4;color:#fff", "");
}
