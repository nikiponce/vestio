---
# Machine-readable tokens (the WHAT). The prose body gives the WHY + the rules.
# contract is THIS DOCUMENT'S shape and has nothing to do with the kit's
# revision below. It moves when a section is added, renamed or removed; a kit
# that never changed can arrive under a new one, and a kit that changed every
# token arrives under the same one. Read them independently.
#
# FIRST key on purpose. `name` is caller-supplied and yamlQuote escapes only the
# double quote, so a crafted kit name can inject lines into this block. Every
# reader of this front matter honours the FIRST occurrence of a key, which puts
# an injected duplicate too late to matter.
contract: "1.0"
kit:
  # The id is the durable handle; name and slug are both mutable.
  # version is this record's monotonic revision: 0 = never versioned,
  # null = the server did not report one. Diff against it; don't hash the file.
  id: "9acaaefd-0fae-49b0-b4de-d95e4b93a7d6"
  version: 1
  slug: "charcoal-vermilion-automotive"
  name: "Charcoal Vermilion Automotive"
colors:
  roles_light:
    background: "#FAF8F5"
    foreground: "#1A1916"
    card: "#FFFFFF"
    card-foreground: "#1A1916"
    popover: "#FFFFFF"
    popover-foreground: "#1A1916"
    primary: "#C94422"
    primary-foreground: "#FFFFFF"
    secondary: "#F2EDE7"
    secondary-foreground: "#3A3730"
    muted: "#F0ECE6"
    muted-foreground: "#6A6458"
    accent: "#F25500"
    accent-foreground: "#1A1916"
    destructive: "#DC2626"
    destructive-foreground: "#FFFFFF"
    border: "#E0DBD2"
    input: "#F0ECE6"
    ring: "#C94422"
    success: "#15803D"
    success-foreground: "#FFFFFF"
    warning: "#D97706"
    warning-foreground: "#1A1916"
    chart-1: "#C94422"
    chart-2: "#F25500"
    chart-3: "#D8724C"
    chart-4: "#AA7124"
    chart-5: "#2E6846"
  roles_dark:
    background: "#1C1A18"
    foreground: "#F0EDE8"
    card: "#252220"
    card-foreground: "#F0EDE8"
    popover: "#2A2724"
    popover-foreground: "#F0EDE8"
    primary: "#C94422"
    primary-foreground: "#FFFFFF"
    secondary: "#2E2B27"
    secondary-foreground: "#C8C4BC"
    muted: "#252220"
    muted-foreground: "#9E9892"
    accent: "#F25500"
    accent-foreground: "#1C1A18"
    destructive: "#CC2D30"
    destructive-foreground: "#FFFFFF"
    border: "#3E3B36"
    input: "#2E2B27"
    ring: "#C94422"
    success: "#3A9E6E"
    success-foreground: "#1C1A18"
    warning: "#D97706"
    warning-foreground: "#1C1A18"
    chart-1: "#C94422"
    chart-2: "#F25500"
    chart-3: "#D8724C"
    chart-4: "#AA7124"
    chart-5: "#6A9B7A"
  palette:
    - { name: "color-1", hex: "#c94422", role: "primary" }
    - { name: "color-2", hex: "#f25500", role: "accent" }
    - { name: "color-3", hex: "#8b2e14", role: "brand-dark" }
    - { name: "color-4", hex: "#1c1a18", role: "background" }
    - { name: "color-5", hex: "#252220", role: "surface" }
    - { name: "color-6", hex: "#2a2724", role: "surface" }
    - { name: "color-7", hex: "#2e2b27", role: "surface" }
    - { name: "color-8", hex: "#f0ede8", role: "foreground" }
    - { name: "color-9", hex: "#c8c4bc", role: "foreground-muted" }
    - { name: "color-10", hex: "#9e9892", role: "foreground-subtle" }
    - { name: "color-11", hex: "#ffffff", role: "surface-light" }
    - { name: "color-12", hex: "#faf8f5", role: "background-light" }
    - { name: "color-13", hex: "#1a1916", role: "foreground-light" }
    - { name: "color-14", hex: "#3a3730", role: "foreground-muted-light" }
    - { name: "color-15", hex: "#6a6458", role: "foreground-subtle-light" }
    - { name: "color-16", hex: "#3e3b36", role: "border" }
    - { name: "color-17", hex: "#e0dbd2", role: "border-light" }
    - { name: "color-18", hex: "#f0ece6", role: "surface-muted" }
    - { name: "color-19", hex: "#d8724c", role: "data-viz" }
    - { name: "color-20", hex: "#aa7124", role: "data-viz" }
    - { name: "color-21", hex: "#3c4b2c", role: "data-viz" }
    - { name: "color-22", hex: "#6a9b7a", role: "data-viz" }
    - { name: "color-23", hex: "#3a9e6e", role: "success" }
    - { name: "color-24", hex: "#15803d", role: "success-light" }
    - { name: "color-25", hex: "#dc2626", role: "destructive" }
    - { name: "color-26", hex: "#cc2d30", role: "destructive-dark" }
    - { name: "color-27", hex: "#d97706", role: "warning" }
typography:
  heading: { family: "Plus Jakarta Sans", weights: [400, 500, 600, 700] }
  body: { family: "DM Sans", weights: [400, 500, 700] }
  mono: { family: "JetBrains Mono", weights: [400, 500, 700] }
  scale: "major-third"
  sizes: { hero: "4rem", h1: "2.5rem", h2: "2rem", body: "0.9375rem", small: "0.8125rem" }
  lineHeight: { tight: "1.15", body: "1.6" }
spacing:
  density: "balanced"
  base: "1rem"
  container: "80rem"
radius:
  sm: "0.25rem"
  md: "0.5rem"
  lg: "0.875rem"
  xl: "1.25rem"
components:
  button: { radius: "0.5rem", shape: "rounded", fill: "solid" }
  card: { radius: "0.875rem" }
  input: { radius: "0.5rem" }
  badge: { radius: "9999px" }
  borderWidth: "1px"
---

# Charcoal Vermilion Design System

Source kit: Charcoal Vermilion Automotive (id `9acaaefd-0fae-49b0-b4de-d95e4b93a7d6`, version `1`, slug `charcoal-vermilion-automotive`). The id is the durable handle; the name and slug can change.
Domain: not set. Do not invent one; leave domain placeholders out of the markup.
Best for: automotive and motorsport media, editorial news dashboards, product discovery platforms, enthusiast community apps
Targets: Next.js, Remix, SvelteKit, Astro

## Agent Rules
- Use these exact fonts, colors, semantic tokens, radius, and spacing values.
- Do not invent new hex values, gradient palettes, font families, card radii, or shadow styles.
- Prefer shadcn semantic classes such as `bg-background`, `text-foreground`, `bg-primary`, `text-muted-foreground`, `border-border`, and `ring-ring`.
- Never use literal color utilities like `text-white`, `bg-white`, `bg-black`, or raw hex in markup. Every color comes from a semantic token.
- If a requested component needs a missing role, map it to the closest semantic token before creating a new one.
- Keep to this kit's palette: at most ~5 prominent colors (one brand + neutrals + one or two accents) and at most 2 font families. Don't add a third typeface or extra accent hues.
- Don't default to purple/violet or a blue→purple gradient unless they are this kit's actual brand colors.
- No decorative AI clichés: no gradient blobs/orbs, glassmorphism, or floating 3D shapes unless a motif below calls for them; never use emoji as icons (use the kit's icon set).
- Mobile-first and responsive; Flexbox for most layouts and the Tailwind spacing scale (no arbitrary pixel values); apply `text-balance`/`text-pretty` to headings.
- Write real, specific copy in the brand's voice. Never lorem ipsum or generic superlatives ('best-in-class', 'seamless', 'Build the future').
- Honor the Components, Page Structure, and Do's & Don'ts sections below, not generic shadcn defaults.
- Keep the shell and all content cards near-black charcoal (#1c1a18 to #2a2724); use vivid orange-red (#c94422) only for featured and recommended card sections, never the page background or full-screen fills.
- When headingHighlight applies, seat a major feature heading on a solid orange-red (#c94422) filled card with white text directly on the fill and no overlay or shadow.
- Use full-bleed photography as the primary hero panel surface: images fill their card edge-to-edge with no internal padding or inner border (cardBorderWidth is 0).
- Use the diagonal up-right arrow icon as the primary forward-navigation motif on cards; do not substitute a chevron or standard right-arrow.
- Stack unlabeled sidebar action buttons (comment, like, bookmark) as circular pills (9999px radius) on a floating vertical panel, distinct from primary buttons.
- Use sentence case for all headings and body; reserve uppercase for eyebrow and category labels only, never all-caps headlines.
- Render date and numeric widgets as an oversized display numeral with a small stacked uppercase label beneath it in a white card.

## Integrating This Kit
Recommendations, not rules. Everything above describes the design, and breaking it breaks the design. This describes how to wire the design into a codebase, and yours may already have a token layer, a theme provider, or a good reason to differ. Where it does, follow your own conventions and keep the intent.

- Define these custom properties once, at `:root` and `.dark`, and reach them everywhere else through semantic utilities. A hex value sitting in a component is a token that escaped.
- If a value appears anywhere in this file, it belongs in your token layer rather than inline: radii, spacing steps and shadow definitions as much as colors.
- Record which version of this brand you built against. It is in the front matter at the top of this file. Keeping it means a later brand change can be handed to you as the part that moved, instead of you re-reading all of this to work out what is different.
- When a component needs a role this kit does not name, map it to the nearest token first. If you genuinely have to add one, add it to the token layer beside the others rather than to the component.
- Keep the dark variant in step. Every token here has a light value and a dark one, and a component wired to only the light set breaks the first time someone flips the theme.
- When a brand change does arrive, apply the token changes before the structural ones. Token changes are usually mechanical and structural rules usually need judgment, so that order banks the mechanical half even if the judgment call takes a while.

## Overview
A high-contrast, dark-native editorial platform where near-black charcoal forms the shell and a single vivid orange-red (#c94422) punctuates featured and recommended card sections. Large full-bleed photography panels dominate the hero area, dark content cards stack alongside, and crisp white widget cards add moments of lift. Typography is clean and geometric, using sentence-case headlines, uppercase eyebrow labels, and strong hierarchy.

## Personality
- **Feels like:** kinetic, editorial, raw, precise, authoritative.
- **Not like:** bubbly consumer SaaS with rounded cards, pastel accent fills, and friendly micro-illustrations, glassmorphism or frosted-panel layering over the hero photography, full-bleed purple or blue gradient backgrounds standing in for actual content, corporate or generic stock photography: people shaking hands, blurred speedometers, studio-lit cars on white, soft light-mode defaults using gray borders and box-shadows for depth instead of surface-color contrast.

## Colors
Every color captured from the source. Store all of them; a given screen renders only the subset it needs (a chart may use every data-viz color while a hero uses two).

**Brand**
- `#c94422`: primary 1
- `#8b2e14`: brand-dark 3

**Surfaces**
- `#1c1a18`: background 4
- `#252220`: surface 5
- `#2a2724`: surface 6
- `#2e2b27`: surface 7
- `#ffffff`: surface-light 11
- `#faf8f5`: background-light 12
- `#f0ece6`: surface-muted 18

**Ink / text**
- `#f0ede8`: foreground 8
- `#c8c4bc`: foreground-muted 9
- `#9e9892`: foreground-subtle 10
- `#1a1916`: foreground-light 13
- `#3a3730`: foreground-muted-light 14
- `#6a6458`: foreground-subtle-light 15

**Accents**
- `#f25500`: accent 2

**Data-viz series**
- `#d8724c`: data-viz 19
- `#aa7124`: data-viz 20
- `#3c4b2c`: data-viz 21
- `#6a9b7a`: data-viz 22

**Borders**
- `#3e3b36`: border 16
- `#e0dbd2`: border-light 17

**Other**
- `#3a9e6e`: success 23
- `#15803d`: success-light 24
- `#dc2626`: destructive 25
- `#cc2d30`: destructive-dark 26
- `#d97706`: warning 27

**Semantic roles, light**
- `background`: `#FAF8F5`
- `foreground`: `#1A1916`
- `card`: `#FFFFFF`
- `card-foreground`: `#1A1916`
- `popover`: `#FFFFFF`
- `popover-foreground`: `#1A1916`
- `primary`: `#C94422`
- `primary-foreground`: `#FFFFFF`
- `secondary`: `#F2EDE7`
- `secondary-foreground`: `#3A3730`
- `muted`: `#F0ECE6`
- `muted-foreground`: `#6A6458`
- `accent`: `#F25500`
- `accent-foreground`: `#1A1916`
- `destructive`: `#DC2626`
- `destructive-foreground`: `#FFFFFF`
- `border`: `#E0DBD2`
- `input`: `#F0ECE6`
- `ring`: `#C94422`
- `success`: `#15803D`
- `success-foreground`: `#FFFFFF`
- `warning`: `#D97706`
- `warning-foreground`: `#1A1916`
- `chart-1`: `#C94422`
- `chart-2`: `#F25500`
- `chart-3`: `#D8724C`
- `chart-4`: `#AA7124`
- `chart-5`: `#2E6846`

**Semantic roles, dark**
- `background`: `#1C1A18`
- `foreground`: `#F0EDE8`
- `card`: `#252220`
- `card-foreground`: `#F0EDE8`
- `popover`: `#2A2724`
- `popover-foreground`: `#F0EDE8`
- `primary`: `#C94422`
- `primary-foreground`: `#FFFFFF`
- `secondary`: `#2E2B27`
- `secondary-foreground`: `#C8C4BC`
- `muted`: `#252220`
- `muted-foreground`: `#9E9892`
- `accent`: `#F25500`
- `accent-foreground`: `#1C1A18`
- `destructive`: `#CC2D30`
- `destructive-foreground`: `#FFFFFF`
- `border`: `#3E3B36`
- `input`: `#2E2B27`
- `ring`: `#C94422`
- `success`: `#3A9E6E`
- `success-foreground`: `#1C1A18`
- `warning`: `#D97706`
- `warning-foreground`: `#1C1A18`
- `chart-1`: `#C94422`
- `chart-2`: `#F25500`
- `chart-3`: `#D8724C`
- `chart-4`: `#AA7124`
- `chart-5`: `#6A9B7A`

### CSS variables (paste into globals.css)
```css
:root {
  --radius: 0.875rem;
  --button-radius: 0.5rem;
  --card-radius: 0.875rem;
  --input-radius: 0.5rem;
  --border-width: 1px;
  --background: 36 33.33% 97.06%;
  --foreground: 45 8.33% 9.41%;
  --card: 0 0% 100%;
  --card-foreground: 45 8.33% 9.41%;
  --popover: 0 0% 100%;
  --popover-foreground: 45 8.33% 9.41%;
  --primary: 12.22 71.06% 46.08%;
  --primary-foreground: 0 0% 100%;
  --secondary: 32.73 29.73% 92.75%;
  --secondary-foreground: 42 9.43% 20.78%;
  --muted: 36 25% 92.16%;
  --muted-foreground: 40 9.28% 38.04%;
  --accent: 21.07 100% 47.45%;
  --accent-foreground: 45 8.33% 9.41%;
  --destructive: 0 72.22% 50.59%;
  --destructive-foreground: 0 0% 100%;
  --border: 38.57 18.42% 85.1%;
  --input: 36 25% 92.16%;
  --ring: 12.22 71.06% 46.08%;
  --success: 142.43 71.81% 29.22%;
  --success-foreground: 0 0% 100%;
  --warning: 32.13 94.62% 43.73%;
  --warning-foreground: 45 8.33% 9.41%;
  --chart-1: 12.22 71.06% 46.08%;
  --chart-2: 21.07 100% 47.45%;
  --chart-3: 16.29 64.22% 57.25%;
  --chart-4: 34.48 65.05% 40.39%;
  --chart-5: 144.83 38.67% 29.41%;
}

.dark {
  --background: 30 7.69% 10.2%;
  --foreground: 37.5 21.05% 92.55%;
  --card: 24 7.25% 13.53%;
  --card-foreground: 37.5 21.05% 92.55%;
  --popover: 30 7.69% 15.29%;
  --popover-foreground: 37.5 21.05% 92.55%;
  --primary: 12.22 71.06% 46.08%;
  --primary-foreground: 0 0% 100%;
  --secondary: 34.29 8.24% 16.67%;
  --secondary-foreground: 40 9.84% 76.08%;
  --muted: 24 7.25% 13.53%;
  --muted-foreground: 30 5.83% 59.61%;
  --accent: 21.07 100% 47.45%;
  --accent-foreground: 30 7.69% 10.2%;
  --destructive: 358.87 63.86% 48.82%;
  --destructive-foreground: 0 0% 100%;
  --border: 37.5 6.9% 22.75%;
  --input: 34.29 8.24% 16.67%;
  --ring: 12.22 71.06% 46.08%;
  --success: 151.2 46.3% 42.35%;
  --success-foreground: 30 7.69% 10.2%;
  --warning: 32.13 94.62% 43.73%;
  --warning-foreground: 30 7.69% 10.2%;
  --chart-1: 12.22 71.06% 46.08%;
  --chart-2: 21.07 100% 47.45%;
  --chart-3: 16.29 64.22% 57.25%;
  --chart-4: 34.48 65.05% 40.39%;
  --chart-5: 139.59 19.68% 51.18%;
}
```

## Data Visualisation
The five `chart` roles above are this kit's own series colors, measured on its dark set: closest pair 9 CIEDE2000 (5 under colorblind simulation), 2 hue families, 7 from the nearest status role. Use them for up to 4 series and no more.

Beyond that the semantic roles run out, so use these two scales. They are derived from this kit's own hue and register, they are held clear of `destructive`, `warning` and `success`, and they are not tokens: regenerate them from the kit rather than hand-editing one value.

**Ordinal** (low to high) for ONE dimension: severity, volume, age, completion. Never use it for unrelated categories.
```css
:root {
  --data-ordinal-1: #dfdb99;
  --data-ordinal-2: #b7b059;
  --data-ordinal-3: #908700;
  --data-ordinal-4: #675f00;
  --data-ordinal-5: #403900;
}
```

**Categorical** for independent categories, assigned in this order.
```css
:root {
  --data-category-1: #fa7e6e;
  --data-category-2: #ffb93c;
  --data-category-3: #917500;
  --data-category-4: #80a525;
  --data-category-5: #007122;
  --data-category-6: #00aeb2;
  --data-category-7: #0089a4;
  --data-category-8: #289dee;
  --data-category-9: #5f6cd2;
  --data-category-10: #ac7ae1;
  --data-category-11: #ad4e9b;
  --data-category-12: #e26789;
}
```

Measured on these two scales for this kit: closest pair of categories 14 CIEDE2000, closest ordinal step 12, and nothing in either scale comes closer than 18 to a status role. A chart that plots categories must never reuse a status color, or a plain category reads as a health report.

- Encode meaning twice wherever it carries weight. Color alone fails for a colorblind reader and in print; pair it with a label, a shape, an icon or a position.
- Keep `destructive`, `warning` and `success` for state. If your domain uses green to mean "no findings", do not also spend green on a category.
- One scale per chart. Mixing the ordinal and categorical scales in one legend tells the reader the categories are ranked.

## Typography
- Heading: Plus Jakarta Sans via `--font-heading`, weights 400, 500, 600, 700
- Body: DM Sans via `--font-sans`, weights 400, 500, 700
- Mono: JetBrains Mono via `--font-mono`, weights 400, 500, 700
- Scale (major-third): hero `4rem`, h1 `2.5rem`, h2 `2rem`, body `0.9375rem`, small `0.8125rem` (captions, labels, meta)
- Line height: tight `1.15`, body `1.6`
- Voice: headings title/sentence case at weight `700`, tracking `-0.025em`; body weight `400`, tracking `0em`.

### Next.js Font Setup
```ts
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from "next/font/google"

export const headingFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400","500","600","700"],
  variable: "--font-heading",
})

export const bodyFont = DM_Sans({
  subsets: ["latin"],
  weight: ["400","500","700"],
  variable: "--font-sans",
})

export const monoFont = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400","500","700"],
  variable: "--font-mono",
})
```

## Layout
- Spacing density `balanced`, base `1rem`, container `80rem`, section `5rem`.
- Radius scale: sm `0.25rem`, md `0.5rem`, lg `0.875rem`, xl `1.25rem`.
- **Surface system:** multi-surface. several distinct surfaces coexist (e.g. light content + a dark rail). A dark charcoal shell hosts dark content cards (differentiated by background color, no borders), vivid orange-red feature cards for highlighted sections only, and white widget cards for dates and utility. Full-bleed photography is a fifth implicit surface. The app background is never white: warm cream (#faf8f5) in light mode, near-black charcoal (#1c1a18) in dark mode.
  1. `#1c1a18` background / `#f0ede8` ink: Surface 1
  2. `#252220` background / `#f0ede8` ink: Surface 2
  3. `#c94422` background / `#ffffff` ink: Surface 3
  4. `#ffffff` background / `#1a1916` ink: Surface 4

## Elevation & Depth
- Shadows: sm `0 1px 3px rgba(0,0,0,0.50)`, md `0 4px 16px rgba(0,0,0,0.60)`, lg `0 8px 32px rgba(0,0,0,0.65)`, xl `0 20px 60px rgba(0,0,0,0.75)`.
- Use shadows only for genuine elevation (menus, popovers); flat surfaces rely on `border-border`.
- Gradients: hero `linear-gradient(135deg,#c94422 0%,#f25500 100%)`, brand `linear-gradient(180deg,#c94422 0%,#8b2e14 100%)`, subtle `linear-gradient(180deg,rgba(201,68,34,0.08) 0%,rgba(201,68,34,0) 100%)`.
- Motion: `180ms` (slow `360ms`), easing `cubic-bezier(0.4,0,0.2,1)`.

## Shapes
- Buttons `0.5rem` (rounded), cards `0.875rem`, inputs `0.5rem`, badges `9999px`.
- Borders: `1px` (hairline). Per element: card `0`, input `1px`, button `1px`, badge `0` (`0` = no border on that element).

## Components
Compose components this way, not with generic shadcn defaults. States follow shadcn convention: focus = 2px `ring`, hover = primary/accent at ~90% or a `muted` wash, disabled = ~50% opacity.

**Button**: default `bg-primary text-primary-foreground`, radius `0.5rem` (rounded), solid fill. Tokens: `primary`, `primary-foreground`, `ring`. Anti-pattern: don't ship the primary action as a hollow outline.
**Card / panel**: radius `0.875rem`, **no border**. Elevation comes from shadow, not an outline. Tokens: `card`, `card-foreground`, `shadow`. Anti-pattern: don't add an outline to cards; keep them defined by elevation.
**Input / control**: radius `0.5rem`, `1px` `border-input`, focus `ring`, placeholder `text-muted-foreground`. Tokens: `input`, `ring`, `muted-foreground`.
**Badge / chip**: radius `9999px`, UPPERCASE label on a filled accent chip. Tokens: `accent`/`secondary`, `muted`.
**Display heading**: title/sentence case, weight `700`, tracking `-0.025em`, set on a filled accent/primary block. Token: `foreground` (or `primary-foreground` on a block).

### Sample component
```tsx
export function CharcoalVermilionHero() {
  return (
    <section className="bg-background text-foreground">
      <div className="mx-auto flex min-h-[70vh] max-w-page flex-col justify-center gap-8 px-6 py-20">
        <div className="max-w-3xl">
          <h1 className="font-heading text-5xl leading-none tracking-normal md:text-7xl">
            Sample headline
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-7 text-muted-foreground">
            Supporting copy goes here.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button className="bg-primary text-primary-foreground">Primary action</Button>
          <Button variant="outline">View tokens</Button>
        </div>
      </div>
    </section>
  )
}
```

## Distinctive Motifs
Signature decorative & structural devices. Reproduce these; they define the design as much as the tokens do.
- Bold orange-red (#c94422) color-block feature cards with white text directly on the fill, copy flush to card edges with generous padding, no overlay or shadow.
- Full-bleed, tight-cropped, motion-forward automotive photography filling its container without padding or visible border.
- An oversized date numeral widget: a large display-weight number with a small stacked uppercase label beneath in a contrasting white card.
- A diagonal up-right arrow icon as the recurring forward-navigation affordance, often inside a circular pill button at the bottom-right of feature cards.
- A circular pill action-button stack on a floating vertical sidebar panel, unlabeled, on the right edge of the hero panel.
- A mixed asymmetric editorial grid pairing a tall narrow left feed with a wide full-bleed photography panel at equal height.
- A pill-shaped primary CTA with a small circular accent-colored icon badge prepended on the left.
- Iconography: line icons, 1.5px stroke, install the lucide set, The diagonal up-right arrow is the signature action icon. Sidebar actions (comment, like, bookmark) are unlabeled icons in circular pills; primary CTAs prepend a small circular accent icon badge..
- Navigation: top-bar. Forward navigation on cards uses the diagonal arrow rather than chevrons; category and eyebrow labels are uppercase. Links use a plain style..
- Imagery / texture: Full-bleed, edge-to-edge photography with no internal padding or visible border, inheriting the card radius., Tight-cropped, motion-forward automotive imagery with motion blur and dynamic angles., Reserve the widest panels for hero photography; crop tightly to the subject and let dark cards and orange-red blocks frame it..

## Page Structure & Layout
Compose pages this way. AI output goes generic at the layout level, not the color level, so these rules matter as much as the tokens.

**Structure**
- Anchor every view with an asymmetric editorial split: a narrow vertical feed column (article list stacked above the single color-block feature card) paired with a dominant wide full-bleed photography panel at equal height, column widths are never equal, target roughly 1:2 or 1:3 ratio
- Hero real estate belongs to photography, not a headline: one full-bleed image fills the primary canvas zone edge-to-edge within its container, with the ↗ pill button floating at a corner. No marketing copy overlaid as a text banner across the image surface
- Reserve exactly one orange-red (#C94422) solid-fill section per view for the designated recommended or featured card block: white text flush to edges with generous padding, no inner shadow, no overlay; multiple orange-red fills destroy the editorial signal
- Establish dark surface depth through background-color shift alone: shell at #1C1A18, content cards at #252220, white widget cards at #FAF8F5, cardBorderWidth is always zero, no drop shadows on any dark card surface
- Eyebrow labels, category chips, and abbreviated date strings in uppercase only; all headline and body copy in sentence-case; strict left-alignment throughout the entire grid: no centered text block, heading, or CTA anywhere in the layout
- Render article and event dates as an oversized display-weight numeral (e.g. '12') with a small stacked uppercase month label ('JUNE') inside a white widget card. Never as a standard inline date string or timestamp

**Never use these layouts**
- Never a centered single-column hero with a gradient or color-tinted background and a marketing tagline. The primary surface is always a full-bleed photography panel inside an asymmetric editorial grid, not a text-forward banner
- Never three-up icon feature cards with abstract icons and short platitude copy. This kit uses color-blocked photography teasers with real article titles, category eyebrows, and the ↗ navigation motif as the proof of quality
- Never a 'trusted by' logo cloud, star-rating testimonial carousel, or social-proof strip as a primary page section: editorial authority is conveyed through content density and real article hierarchy, not endorsement rows
- Never apply orange-red to a full-page background, section wrapper, navbar, or hero panel: #C94422 is a card-fill accent scoped to exactly one designated featured block per layout, not a brand wash or canvas color
- Never use equal-width column grids: paired panels must carry deliberate size contrast; uniform column layouts collapse the asymmetric magazine structure the kit's visual identity depends on
- Never default to a light-mode or white-background shell on any inner page: all page and section backgrounds remain near-black (#1C1A18); only inset white widget cards and the single orange-red feature block break the dark field

## Do's and Don'ts
The rules that keep generated UI in this design's world instead of a generic theme.

**Do**
- Fill recommended and featured cards with solid orange-red (#c94422) and set white text directly on the fill, flush to card edges.
- Use full-bleed photography for the main hero panel, cropped tight, filling the card and inheriting its radius with no internal padding.
- Apply sentence case to headings and body; use uppercase only for eyebrows, category chips, and abbreviated date labels.
- Use the diagonal arrow icon as the primary forward-navigation cue on interactive cards.
- Differentiate dark card surfaces from the shell with background shifts (#252220 vs #1c1a18) rather than borders or shadows.
- Use pill radius (9999px) for indicator chips and sidebar buttons, and 0.5rem rounded radius for primary action buttons.

**Don't**
- Never set the app background to white or generic light grey; the shell is near-black charcoal.
- Never apply orange-red to full-page or section-wide backgrounds outside feature card blocks.
- Never add drop shadows to dark content cards; use background differentiation for depth.
- Never all-caps headline or body copy; uppercase is only for labels and abbreviated dates.
- Never center-align headings or body; keep strict left alignment across the grid.
- Never substitute a muted orange or a generic blue for the primary; keep #c94422 at full saturation.