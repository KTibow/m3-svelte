import { readFile } from "node:fs/promises";

export type Demo = {
  friendlyName: string;
  minimalDemo: string;
  components: string;
  fullDemoTs: string;
  fullDemoSvelte: string;
  warning?: string;
  notes?: string;
};

export async function loadDemos(): Promise<Demo[]> {
  const demos = await readFile("src/demos.md", "utf8");
  const demosList = [
    ...demos.matchAll(
      /## (.+)\n\n(?:> Warning: (.+)\n\n)?(?:Notes:\n\n([^]*?)\n\n)?Minimal demo:\n\n```svelte\n([^]+?)\n```\n\nFull demo:\n\n```use\n([^]*?)\n```\n\n```ts\n([^]*?)\n```\n\n```svelte\n([^]+?)\n```/g,
    ),
  ];

  return demosList.map(
    ([, friendlyName, warning, notes, minimalDemo, components, fullDemoTs, fullDemoSvelte]) => ({
      friendlyName,
      minimalDemo,
      components,
      fullDemoTs,
      fullDemoSvelte,
      ...(warning ? { warning } : {}),
      ...(notes ? { notes } : {}),
    }),
  );
}

/** Components that demos borrow for their controls, and the demo that's actually about each. */
const borrowed: Record<string, string> = {
  Button: "Button",
  FAB: "FAB",
  Checkbox: "Checkbox",
  Slider: "Slider",
  Menu: "Menu",
  MenuItem: "Menu",
};

/** The components a demo is about, without the ones it only borrows. */
export const ownComponents = (demo: Demo) =>
  demo.components
    .split("\n")
    .filter((c) => c && (!Object.hasOwn(borrowed, c) || borrowed[c] == demo.friendlyName));
