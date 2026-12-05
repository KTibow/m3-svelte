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
`--m3v-source`:

```css
@import "m3-svelte/etc/livetheme/tonalspot2025.css";

:root {
  color-scheme: light dark;
  --m3v-source: #2e7d32;
}
```

`--m3v-source` takes any CSS color, such as `AccentColor` for the user's system accent, and can
change at runtime:

```ts
document.documentElement.style.setProperty("--m3v-source", color);
```

To theme part of a page, add the class `m3-theme` to that element and set `--m3v-source` on it.
This doesn't work with `vite-plugin-token-shaker`, which keeps theme colors on `:root`.

The other files are other styles:

| Style       | Files                                      | Look                     |
| ----------- | ------------------------------------------ | ------------------------ |
| Tonal Spot  | `tonalspot2025.css`, `tonalspot2021.css`   | The classic look         |
| Vibrant     | `vibrant2025.css`, `vibrant2021.css`       | Vivid colors all around  |
| Expressive  | `expressive2025.css`, `expressive2021.css` | Harmoniously rotated     |
| Neutral     | `neutral2025.css`, `neutral2021.css`       | Almost grayscale         |
| Rainbow     | `rainbow2021.css`                          | Vivid primary, drab rest |
| Fruit Salad | `fruitsalad2021.css`                       | Spin the chroma around   |

A live theme approximates Material Color Utilities (MCU) rather than matching it. It's close: for
Tonal Spot 2025, the median color differs from MCU by 0.37 ΔE (OKLab × 100) and 99% of colors by
under 2.5. It costs about 2.4 KB gzipped, plus the work of computing the colors on each page load.
The rare large misses come from sources right next to a hue where MCU itself jumps: in the 2025
styles a role's hue can swing 70–200° across one degree of source hue, and a source within a degree
of such a jump can land on the other side, off by up to 30 ΔE in Vibrant 2025.

So prefer a baked theme when the color is fixed. You also need one for:

- exact MCU colors
- a contrast level other than the default
- the `Content`, `Fidelity`, `Monochrome` or `CMF` variants
- the `dim`, `bright` and `fixed` roles, such as `--m3c-surface-dim`, which live themes omit

## Add a custom color

`m3-svelte/etc/livetheme/custom.css` turns any color into four roles, like MCU's `customColor`:

```css
@import "m3-svelte/etc/livetheme/custom.css";
```

```html
<div class="m3-custom" style="--m3v-custom: orange">
  <!-- --m3c-custom, --m3c-on-custom, --m3c-custom-container, --m3c-on-custom-container -->
</div>
```

The hue shifts up to 15° toward `--m3v-source` so the color sits well with the theme. Set
`--m3v-custom-harmonize: 0` to keep it as given. A live theme needs `--m3v-source` anyway; with a
static theme, set it yourself, or the custom roles lose their hue. Each `m3-custom` element has
one custom color; nest another element for a second.
