# Kiosk Toggle Card

A dashboard button that hides the top bar and sidebar on the device you tap it on — and brings them back when you tap it again. Each device remembers its own setting.

## Install (HACS custom repository)

1. Push this folder to a GitHub repo.
2. HACS → three-dot menu → **Custom repositories** → paste the repo URL, type **Dashboard**.
3. Install **Kiosk Toggle Card**, then refresh your browser.

## Corner button (no card needed)

Once installed, every dashboard view gets a tiny round button in the bottom-right corner. It's invisible until you hover the mouse over it (on touch screens it shows very faintly). Click it to hide the top bar and sidebar; click again to bring them back.

To turn the corner button off on a device, run `kioskToggle.floating(false)` in the browser console (`kioskToggle.floating(true)` brings it back).

## Use as a card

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
kioskToggle.off()
```

`kioskToggle.debug()` prints what the card can find on the page, which helps when a Home Assistant update breaks something.

## Notes

- Both the top bar and sidebar are hidden with CSS only; Home Assistant's own settings are never changed.
- Because it relies on the frontend's internal layout, a future Home Assistant update could break it.
