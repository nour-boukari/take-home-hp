# HP Offer Tiles Simulator

A client-side web simulator that displays HP promotional offer tiles driven by a JSON data file, with a dropdown to switch between device contexts.

## Setup

No build step required — pure HTML/CSS/JS.

```bash
# Option A: VS Code Live Server (recommended)
# Install the "Live Server" extension, right-click index.html → Open with Live Server

# Option B: Python
python -m http.server 8080
# then open http://localhost:8080

# Option C: Node
npx serve .
# then open http://localhost:3000
```

> **Important:** The page fetches `data/offers.json` via `fetch()`, so it must run over HTTP — opening `index.html` directly as a `file://` URL will cause a CORS error in most browsers.

---

## Architecture

### File structure

```
index.html              Page shell — static structure only
data/offers.json        All content and HTML templates
styles/
  reset.css             Box-sizing, margin, typography resets
  main.css              Design tokens (CSS vars), layout, device card,
                        sections, sticky footer, event log
  tiles.css             Four tile variants: carousel, small, SKU, banner
  components.css        Dropdown (custom listbox), button variants
scripts/
  renderer.js           Template engine (offers.json → DOM)
  tracker.js            Event capture: impression, click, focus
  app.js                Bootstrap, carousel module, dropdown module
assets/images/          example image assets
```

### Rendering approach

Each offer object in `offers.json` carries two kinds of fields:

| Field | Purpose |
|-------|---------|
| `html` | Mustache-style HTML template, e.g. `<h3>{{title}}</h3>` |
| all others | Content values injected into template tokens |

`renderer.js` exposes a `Renderer.render(offerObject)` function that replaces every `{{token}}` in `offerObject.html` with `offerObject[token]`, HTML-escaping all values to prevent XSS. It never touches the template structure itself.

Switching the dropdown triggers:
1. `Tracker.clearImpressions()` — fresh impression events for new render
2. `Carousel.destroy()` — stops the timer, clears the DOM
3. Re-render of all four sections from the new device's `offerSet`
4. `Tracker.observeImpressions()` — new `IntersectionObserver` on rendered tiles

### Carousel

- Auto-rotates between slides every **5 seconds**
- Rotation **pauses** on mouse hover and keyboard focus (accessibility)
- Prev/Next arrows navigate manually
- Arrows are **hidden** when the device has only one carousel slide
- Each slide advance fires a new `offer_impression` event if the tile is in the viewport

---

## Image handling

1. Add your files to `assets/images/` (PNG, JPG, WebP, or SVG)
2. Update the `imageSrc`, `logoSrc`, `imageSrc` fields in `data/offers.json` for the relevant offers

---

## Event schema

All events are logged to `console.log` and displayed in the on-page **Event Log** panel (bottom-right).

### `offer_impression`
Fires when a tile enters the viewport at ≥50% visibility (via `IntersectionObserver`). Each offer ID fires at most once per dropdown selection.

```json
{
  "type": "offer_impression",
  "offerId": "offer-envy-c1",
  "element": "DIV",
  "timestamp": "2026-04-27T14:32:01.123Z"
}
```

### `offer_click`
Fires on any click within a `[data-offer-id]` element.

```json
{
  "type": "offer_click",
  "offerId": "offer-envy-s1",
  "element": "A",
  "targetClass": "btn btn--primary tile__cta",
  "timestamp": "2026-04-27T14:32:08.456Z"
}
```

### `offer_focus`
Fires when keyboard or mouse focus enters a `[data-offer-id]` element.

```json
{
  "type": "offer_focus",
  "offerId": "offer-envy-sku1",
  "element": "ARTICLE",
  "timestamp": "2026-04-27T14:32:10.789Z"
}
```

---

## Assumptions & tradeoffs

- **No framework** — vanilla JS per spec. The renderer, tracker, and app are IIFE modules to avoid global pollution.
- **Session-only sticky footer dismiss** — closing the footer via ✕ hides it until the next page load. `localStorage` persistence was not added since the spec doesn't require it.
- **One offer set per device** — in a real system, offer sets would be fetched server-side per serial number. Here the full dataset is bundled in one JSON file for simulator simplicity.
- **Event deduplication** — impressions are deduplicated per offer ID per dropdown selection so rapid scroll-up/scroll-down does not spam the log.
