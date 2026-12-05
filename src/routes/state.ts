import { writable } from "svelte/store";
import { pushState } from "$app/navigation";
import { resolve } from "$app/paths";

// The site wears the live theme from app.css, as an app following the quick start would.
// The theme editor previews a baked theme by putting its CSS here, which overrides it.
export const styling = writable("");
export const appType = writable("vanilla");
export const sourceColor = writable(0xffd0bcff);
export const secondarySourceColor = writable(0xffffcfee);
export const density = writable<"variable" | number>(0);

export const openThemeModal = (e: MouseEvent) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  pushState(resolve("theme"), { themeModal: true });
};

/** a CSS color as ARGB, as this page resolves it; undefined if it doesn't parse */
export const resolveColor = (css: string) => {
  const temp = document.createElement("div");
  temp.style.color = css;
  document.body.appendChild(temp);
  const resolved = getComputedStyle(temp).color;
  document.body.removeChild(temp);
  const match = resolved.match(/\d+/g);
  if (!match) return undefined;
  const [r, g, b] = match.map(Number);
  return (0xff << 24) | (r << 16) | (g << 8) | b;
};
