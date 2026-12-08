# Kiosk Toggle Card

A dashboard button that hides the top bar and sidebar on the device you tap it on — and brings them back when you tap it again. Each device remembers its own setting.

## Install (HACS custom repository)

1. Push this folder to a GitHub repo.
2. HACS → three-dot menu → **Custom repositories** → paste the repo URL, type **Dashboard**.
3. Install **Kiosk Toggle Card**, then refresh your browser.

## Use

```yaml
type: custom:kiosk-toggle-card
name: Kiosk mode        # optional
hide_header: true       # optional, default true
hide_sidebar: true      # optional, default true
icon_off: mdi:fullscreen        # optional
icon_on: mdi:fullscreen-exit    # optional
```

Tap the card to hide the bars, tap again to restore. The state stays per browser across reloads.

## If you get stuck with the bars hidden

Tap the card again. If the card isn't on the current view, open the browser's dev console and run:

```js
localStorage.removeItem("kiosk-toggle:enabled"); location.reload();
```

## Notes

- Sidebar hiding uses Home Assistant's own "always hidden" sidebar setting, and your previous setting comes back when you turn it off.
- Header hiding injects CSS into the dashboard, so a future Home Assistant frontend update could break that part.
