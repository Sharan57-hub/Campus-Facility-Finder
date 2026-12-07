# Design System

## Source and confidence

The Figma audit observed visual styles, but variable extraction did not return token definitions. Values below are observed design values translated into current CSS tokens. Recheck named variables, interaction states, and screen-specific variants in Figma before treating this as a final canonical token export.

## Colour tokens

| Token | Value | Use |
|---|---|---|
| `--ink` | `#172554` | Main headings, navy surfaces |
| `--ink-soft` | `#17213C` | Secondary dark surface |
| `--brand` | `#2563EB` | Primary action, links, focus accents |
| supporting navy | `#243864` | Hero chip/surface |
| `--muted` | `#53627B` | Supporting text |
| `--line` | `#E3E9F2` | Borders/dividers |
| `--canvas` | `#F8FAFC` | Application canvas |
| `--white` | `#FFFFFF` | Cards and form surfaces |
| light blue | `#EAF1FF`, `#E9F2FF`, `#D5E3F9` | Icon tiles, selected states, hero text |
| map surface | `#EEF4EA` | Map canvas background |
| success | `#DCF7E9` / `#116044` | Open/success state |
| warning | `#FFF1D7` / `#84470A` | Pending state |
| danger | `#FBE8EA` / `#9A2635` | Closed/error state |

The current CSS root tokens live in `src/styles.css`. Semantic status colors and category-marker colors are not all centralized yet.

## Typography

- Typeface: Inter, bundled locally from `@fontsource/inter`.
- Weights available: 400, 500, 600, 700.
- Typical body/control text: 12–16 px; section/card headings: 20–26 px; page headings: 32–36 px; landing display: 58 px.
- Headings use bold weight; controls use medium/semibold. Mobile heading sizes reduce through responsive CSS.

## Spacing, radii, and elevation

- Observed spacing rhythm: 4, 8, 12, 16, 20, 24, 32 px; larger section padding is screen-specific.
- `--radius-control`: 9 px; `--radius-card`: 14 px; chips use pill radii.
- `--shadow-panel`: `0 1px 3px rgb(23 37 84 / 6%)`. Most Figma cards rely on border/surface contrast; verify the shadow token in Figma.

## Breakpoints and responsive rules

- Desktop reference: 1440 px wide.
- Mobile reference: 390 px wide.
- Current CSS adapts layouts at 1024 px and 720 px; the workspace sidebar becomes a drawer on mobile.
- Grid cards collapse to fewer columns and then one column, forms stack vertically, and map height adapts to viewport.
- The current landing hero layout is matched to the desktop Figma dimensions and stacks on mobile.

## Components

- **Primary button:** blue fill, white 14 px semibold, 16 × 10 px padding, 9 px radius.
- **Secondary button:** white surface, pale border, navy label; same dimensions.
- **Danger button:** white/pale-red surface with dark red label.
- **Card:** white surface, 1 px `--line` border, 14 px radius, subtle shadow.
- **Input/select/textarea:** white, 1 px border, 8 px radius, visible keyboard focus.
- **Status badge:** compact pill; success/warning/danger semantic treatments.
- **Navigation:** public horizontal header; workspace sidebar and topbar; mobile drawers for public/campus/admin navigation.
- **Map:** Leaflet image overlay with normalized map coordinates, marker popup, optional draggable edit markers, and route polyline.

## Assets and remaining verification

- Landing illustrations and icons used in the page are local under `src/assets/figma/`; temporary Figma asset URLs are not used at runtime.
- The hero art is layered from the exact Figma SVGs with dimensions derived from the source frame.
- Dashboard icons still use Lucide where the design used repeated interface glyphs; compare those icons against the corresponding screen components before final visual sign-off.
- Verify field errors, hover/pressed states, modal spacing, mobile menu states, chart colors, and non-landing screen assets directly in Figma; the initial implementation is not a pixel-complete 78-frame port.
