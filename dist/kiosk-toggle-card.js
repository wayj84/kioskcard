/*
 * Kiosk Toggle Card for Home Assistant
 * A button that hides/shows the top bar and sidebar on THIS device only.
 * State is kept in the browser's localStorage, so every device is independent.
 */

const VERSION = "1.0.0";
const KEY_ENABLED = "kiosk-toggle:enabled";
const KEY_OPTIONS = "kiosk-toggle:options";
const KEY_PREV_DOCK = "kiosk-toggle:prevDock";
const STYLE_ID = "kiosk-toggle-style";

const HEADER_CSS = `
  .header, .toolbar { display: none !important; }
  :host { --header-height: 0px !important; }
  #view {
    padding-top: env(safe-area-inset-top) !important;
    min-height: 100vh !important;
  }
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

const isEnabled = () => lsGet(KEY_ENABLED, false) === true;
const getOptions = () =>
  Object.assign({ hide_header: true, hide_sidebar: true }, lsGet(KEY_OPTIONS, {}));

// ---------- DOM helpers ----------
const haRoot = () => document.querySelector("home-assistant");

// Search through nested shadow roots for the first element matching selector.
function deepFind(root, selector, depth = 0) {
  if (!root || depth > 12) return null;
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

function setSidebarDock(dock) {
  const ha = haRoot();
  if (!ha) return;
  ha.dispatchEvent(
    new CustomEvent("hass-dock-sidebar", {
      detail: { dock },
      bubbles: true,
      composed: true,
    })
  );
}

function applyHeader(hide) {
  const ha = haRoot();
  if (!ha || !ha.shadowRoot) return;
  const huiRoot = deepFind(ha.shadowRoot, "hui-root");
  if (!huiRoot || !huiRoot.shadowRoot) return;
  const existing = huiRoot.shadowRoot.getElementById(STYLE_ID);
  if (hide && !existing) {
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = HEADER_CSS;
    huiRoot.shadowRoot.appendChild(style);
  } else if (!hide && existing) {
    existing.remove();
  }
}

// Re-apply on every tick: the header element is rebuilt on navigation/reload.
function applyState() {
  const on = isEnabled();
  const opts = getOptions();
  applyHeader(on && opts.hide_header);
}

// ---------- turning kiosk on/off ----------
function setKiosk(on, opts) {
  if (on) {
    lsSet(KEY_OPTIONS, opts);
    if (opts.hide_sidebar) {
      // remember the user's own sidebar setting so we can restore it
      lsSet(KEY_PREV_DOCK, lsGet("dockedSidebar", "docked"));
      setSidebarDock("always_hidden");
    }
  } else {
    const prevOpts = getOptions();
    if (prevOpts.hide_sidebar) {
      const prev = lsGet(KEY_PREV_DOCK, "docked");
      setSidebarDock(prev === "always_hidden" ? "docked" : prev);
    }
  }
  lsSet(KEY_ENABLED, on);
  applyState();
  window.dispatchEvent(new CustomEvent("kiosk-toggle-changed"));
}

// Global watcher: runs on every page load because the resource is loaded globally.
if (!window.__kioskToggleWatcher) {
  window.__kioskToggleWatcher = setInterval(applyState, 750);
  window.addEventListener("location-changed", () => setTimeout(applyState, 50));
  applyState();
}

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
