# Theming

Colors are the `--m3c-*` variables, such as `--m3c-primary`, `--m3c-on-primary`,
`--m3c-surface-container` and `--m3c-primary-container-subtle`. Pair each color with its `on-`
counterpart for text. Your theme defines them, usually as `light-dark()` pairs on `:root`, so they
follow the user's light/dark preference.

## Make a theme

The [theme editor](https://kendell.dev/m3-svelte/theme) does this interactively; its Copy button
gives you a complete stylesheet. To do it from a script:

```sh
pnpm install -D @ktibow/material-color-utilities-nightly
```

```js
// generate-theme.js
import { DynamicScheme, Hct, Variant } from "@ktibow/material-color-utilities-nightly";
import { colors, genCSS } from "m3-svelte/etc/colors";

const scheme = (isDark) =>
  new DynamicScheme({
    sourceColorHct: Hct.fromInt(0xff6750a4),
    variant: Variant.TONAL_SPOT,
    contrastLevel: 0, // -1 to 1
    isDark,
    specVersion: "2025",
  });

// Remove this filter if you use the dim, bright or fixed roles.
const roles = colors.filter((c) => !/dim|bright|fixed/.test(c.name));
console.log(genCSS(scheme(false), scheme(true), roles));
```

```sh
node generate-theme.js > src/theme.css
```

Run it from your project root as an ES module (`"type": "module"`, or name it `.mjs`). Then
import it from `app.css`:

```css
@import "./theme.css";
```

You still define `--m3-density` yourself, as in [getting-started.md](./getting-started.md).

## Live themes

`m3-svelte/etc/livetheme/` has themes that compute the whole scheme in CSS from one color,
`--m3v-source`. They approximate Material Color Utilities rather than match it, so prefer a baked
theme when the color is fixed.

```css
@import "m3-svelte/etc/livetheme/tonalspot2025.css";

:root {
  color-scheme: light dark;
  --m3v-source: #2e7d32;
}
```

The other files there are other variants: `expressive`, `fruitsalad`, `neutral`, `rainbow` and
`vibrant`, each for the 2021 or 2025 spec (`fruitsalad` and `rainbow` are 2021 only).
