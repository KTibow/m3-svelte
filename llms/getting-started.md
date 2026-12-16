# Getting started

## 1. Install

```sh
pnpm install -D m3-svelte vite-plugin-functions-mixins @ktibow/iconset-material-symbols @fontsource-variable/google-sans-flex
```

## 2. Enable the Vite plugin

```ts
// vite.config.ts
import { defineConfig } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
import { functionsMixins } from "vite-plugin-functions-mixins";

export default defineConfig({
  build: { cssTarget: "esnext" },
  plugins: [sveltekit(), functionsMixins({ deps: ["m3-svelte"] })],
});
```

Without SvelteKit, use `svelte()` from `@sveltejs/vite-plugin-svelte` in place of `sveltekit()`.

Keep `cssTarget`: it stops the minifier from rewriting `light-dark()`, which would ignore a nested
`color-scheme` and make every color transparent under `vite-plugin-token-shaker`.

## 3. Add the styles

Pick your colors in the [theme editor](https://kendell.dev/m3-svelte/theme) and click Copy. You get
a whole stylesheet: M3 Svelte's imports, the `--m3-density` function, and your colors. Paste it
into `app.css`, then add the font and base text styles:

```css
/* app.css */
@import "m3-svelte/etc/styles.css";
@import "m3-svelte/etc/recommended-styles.css";
@import "@fontsource-variable/google-sans-flex/opsz.css"; /* add */

@function --m3-density(--size) {
  result: var(--size);
}
:root {
  color-scheme: light dark;
  --m3c-surface: light-dark(#fdf7fe, #0f0d12);
  /* ...the rest of your colors */
}

/* add */
:root {
  @apply --m3-body-large;
  background-color: var(--m3c-surface);
  color: var(--m3c-on-surface);
}
```

If you can't use the editor (for example, you're a coding agent), start with a live theme, which
computes the colors in CSS from one source color. Use this as `app.css`:

```css
/* app.css */
@import "m3-svelte/etc/styles.css";
@import "m3-svelte/etc/recommended-styles.css";
@import "m3-svelte/etc/livetheme/tonalspot2025.css";
@import "@fontsource-variable/google-sans-flex/opsz.css";

@function --m3-density(--size) {
  result: var(--size);
}
:root {
  color-scheme: light dark;
  --m3v-source: #6750a4; /* your brand color */
  @apply --m3-body-large;
  background-color: var(--m3c-surface);
  color: var(--m3c-on-surface);
}
```

To bake exact colors from a script instead, see [theming.md](./theming.md).

Import `app.css` from your root `+layout.svelte` (or your entry file without SvelteKit).

## 4. Use components

```svelte
<script>
  import { Button } from "m3-svelte";
</script>

<Button onclick={() => alert("Hello world")}>Click me</Button>
```

Each component has a page in [components/](./components/README.md). Use them instead of writing
your own. For your app's navigation, start from the layout in
[Nav for C/M/L/X](./components/nav-for-c-m-l-x.md).

## Harmless warnings

- `svelte-check` reports `Unknown at rule @apply`. The Vite plugin handles `@apply` at build time.
