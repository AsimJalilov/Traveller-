# @travelapp/brand

The platform logo lives in **one file**: `logo.svg` (or `logo.png` if the owner sends a PNG —
exactly one of the two may exist; a test fails otherwise). Every share card, the web
`BrandLogo` component and `/brand/logo.svg` read it through `src/index.ts`, so replacing that
file (and deploying) changes the logo on every new card on web and app with no other change.

Today it holds the owner's **freevisly** logo (Figma, 2 Jan 2027): the blue "fv" mark
(#0032FE) and the "freevisly" wordmark as paths (#21272F; an embedded
`prefers-color-scheme` style turns the wordmark light on dark backgrounds in browsers, while
image renderers keep the dark fill). The favicon `apps/web/public/icon.svg` and the app icons in
`apps/mobile/assets` carry the same mark.

Ideal source: an SVG (or a ≥ 1024 px transparent PNG) that reads on light and dark
backgrounds; cards place it in a 96 px-high box, up to 360 px wide. App icons, favicon and the
splash screen are separate store assets and are not part of this switch.
