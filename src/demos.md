## Button

Notes:

Without `onclick`, a Button is `type="submit"`, so it submits a surrounding form. With `onclick`, it's `type="button"`.

It renders as a link with `href`, a `<label>` with `label` (put an `<input>` inside), or a `<summary>` with `summary`.

Minimal demo:

```svelte
<Button variant="elevated" onclick={() => alert("!")}>Hello</Button>
```

Full demo:

```use
Button
```

```ts
let variant: "elevated" | "filled" | "tonal" | "outlined" | "text" = $state("filled");
let action: "click" | "link" | "toggle" = $state("click");
let square = $state(false);
let iconType: "none" | "left" | "full" = $state("none");
const sizes = ["xs", "s", "m", "l", "xl"] as const;
const sizeLabels = ["Extra small", "Small", "Medium", "Large", "Extra large"] as const;
let sizeIndex = $state(1);
let enabled = $state(true);
```

```svelte
<label>
  <Arrows
    list={["elevated", "filled", "tonal", "outlined", "text"]}
    bind:value={variant}
    initialIndex={1}
  />
  {variant[0].toUpperCase() + variant.slice(1)}
</label>
<label>
  <Arrows list={["click", "link", "toggle"]} bind:value={action} />
  {action[0].toUpperCase() + action.slice(1)}
</label>
<label>
  <Switch bind:checked={square} />
  {square ? "Square" : "Round"}
</label>
<label>
  <Arrows list={["none", "left", "full"]} bind:value={iconType} />
  {iconType == "none" ? "No icon" : iconType == "left" ? "Left icon" : "Icon"}
</label>
<Slider bind:value={sizeIndex} min={0} max={4} step={1} stops format={(n) => sizeLabels[n]} />
{#if action == "click" || action == "toggle"}
  <label>
    <Switch bind:checked={enabled} />
    {enabled ? "Enabled" : "Disabled"}
  </label>
{/if}
{#snippet demo()}
  <div>
    <Button
      {variant}
      {square}
      size={sizes[sizeIndex]}
      {...{
        click: { onclick: () => {}, disabled: !enabled },
        link: { href: "https://example.com" },
        toggle: { label: true },
      }[action]}
      {iconType}
    >
      {#if action == "toggle"}
        <input type="checkbox" disabled={!enabled} />
      {/if}
      {#if iconType == "none"}
        Hello
      {:else if iconType == "left"}
        <Icon icon={iconCircle} /> Hello
      {:else}
        <Icon icon={iconCircle} />
      {/if}
    </Button>
  </div>
{/snippet}

<style>
  #button-input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
</style>
```

## Connected buttons

Minimal demo:

```svelte
<ConnectedButtons>
  <Button label><input type="checkbox" bind:checked={itemA} />A</Button>
  <Button label><input type="checkbox" bind:checked={itemB} />B</Button>
</ConnectedButtons>
```

Full demo:

```use
ConnectedButtons
Button
```

```ts
let variant: "filled" | "tonal" = $state("filled");
let multiselect = $state(true);
const sizes = ["xs", "s", "m", "l", "xl"] as const;
const sizeLabels = ["Extra small", "Small", "Medium", "Large", "Extra large"] as const;
let sizeIndex = $state(1);
```

```svelte
<label>
  <Arrows list={["filled", "tonal"]} bind:value={variant} />
  {variant[0].toUpperCase() + variant.slice(1)}
</label>
<label>
  <Switch bind:checked={multiselect} />
  {multiselect ? "Multi-select" : "Single-select"}
</label>
<Slider bind:value={sizeIndex} min={0} max={4} step={1} stops format={(n) => sizeLabels[n]} />
{#snippet demo()}
  {@const size = sizes[sizeIndex]}
  <ConnectedButtons>
    <Button {variant} {size} square label>
      <input type={multiselect ? "checkbox" : "radio"} checked name="connectedbuttons" />Alpha
    </Button>
    <Button {variant} {size} square label>
      <input type={multiselect ? "checkbox" : "radio"} name="connectedbuttons" />Beta
    </Button>
    <Button {variant} {size} square label>
      <input type={multiselect ? "checkbox" : "radio"} name="connectedbuttons" />Charlie
    </Button>
  </ConnectedButtons>
{/snippet}
```

## Split button

Minimal demo:

```svelte
<SplitButton variant="filled" onclick={() => alert("!")}>
  Hello
  {#snippet menu()}
    and more
  {/snippet}
</SplitButton>
```

Full demo:

```use
SplitButton
Menu
MenuItem
```

```ts
let variant: "elevated" | "filled" | "tonal" | "outlined" = $state("filled");
let position: "inner-down" | "inner-up" | "right-down" | "right-up" = $state("inner-down");
let iconType: "none" | "left" | "full" = $state("none");
```

```svelte
<label>
  <Arrows
    list={["elevated", "filled", "tonal", "outlined"]}
    bind:value={variant}
    initialIndex={1}
  />
  {variant[0].toUpperCase() + variant.slice(1)}
</label>
<label>
  <Arrows list={["inner-down", "inner-up", "right-down", "right-up"]} bind:value={position} />
  {position[0].toUpperCase() + position.slice(1).replace("-", " ")}
</label>
<label>
  <Arrows list={["none", "left", "full"]} bind:value={iconType} />
  {iconType == "none" ? "No icon" : iconType == "left" ? "Left icon" : "Icon"}
</label>

{#snippet demo()}
  <div>
    <SplitButton
      {variant}
      x={position.startsWith("inner") ? "inner" : "right"}
      y={position.endsWith("down") ? "down" : "up"}
      onclick={() => {}}
    >
      {#if iconType == "none"}
        Hello
      {:else if iconType == "left"}
        <Icon icon={iconCircle} /> Hello
      {:else}
        <Icon icon={iconCircle} />
      {/if}
      {#snippet menu()}
        <Menu>
          <MenuItem icon={iconCircle} onclick={() => {}}>Alpha</MenuItem>
          <MenuItem icon={iconSquare} onclick={() => {}}>Beta</MenuItem>
          <MenuItem icon={iconTriangle} onclick={() => {}}>Charlie</MenuItem>
        </Menu>
      {/snippet}
    </SplitButton>
  </div>
{/snippet}
```

## FAB

Minimal demo:

```svelte
<FAB color="primary" icon={iconCircle} onclick={() => alert("!")} />
```

Full demo:

```use
FAB
```

```ts
let color:
  | "primary-container"
  | "secondary-container"
  | "tertiary-container"
  | "primary"
  | "secondary"
  | "tertiary" = $state("primary-container");
const sizes = ["normal", "medium", "large"] as const;
let sizeIndex = $state(0);
let iconTextSetup: "icon" | "both" | "text" = $state("icon");
```

```svelte
<label>
  <Arrows
    list={[
      "primary-container",
      "secondary-container",
      "tertiary-container",
      "primary",
      "secondary",
      "tertiary",
    ]}
    bind:value={color}
  />
  {color[0].toUpperCase() + color.slice(1).replace("-", " ")}
</label>
<Slider
  bind:value={sizeIndex}
  min={0}
  max={2}
  step={1}
  stops
  format={(n) => sizes[n][0].toUpperCase() + sizes[n].slice(1)}
/>
<label>
  <Arrows list={["icon", "both", "text"]} bind:value={iconTextSetup} />
  {iconTextSetup == "icon" ? "Icon only" : iconTextSetup == "both" ? "Icon and text" : "Text only"}
</label>
{#snippet demo()}
  {@const size = sizes[sizeIndex]}
  <div>
    <FAB
      {color}
      {size}
      {...iconTextSetup == "icon"
        ? { icon: iconCircle }
        : iconTextSetup == "both"
          ? { icon: iconCircle, text: "Hello" }
          : { text: "Hello" }}
      onclick={() => {}}
    />
  </div>
{/snippet}
```

## Card

Minimal demo:

```svelte
<Card variant="filled">Hello</Card>
<Card variant="filled" onclick={() => alert("!")}>Hello</Card>
```

Full demo:

```use
Card
```

```ts
let variant: "filled" | "outlined" | "elevated" = $state("filled");
let clickable = $state(false);
```

```svelte
<label>
  <Arrows list={["filled", "outlined", "elevated"]} bind:value={variant} />
  {variant[0].toUpperCase() + variant.slice(1)}
</label>
<label>
  <Switch bind:checked={clickable} />
  {clickable ? "Clickable" : "Not clickable"}
</label>
{#snippet demo()}
  <Card {variant} {...clickable ? { onclick: () => {} } : {}}>Hello</Card>
{/snippet}
```

## List

> Warning: Not updated to M3 Expressive

Notes:

`ListItem` renders its own `<li>`, so put items directly in a `<ul>` or `<ol>`, not in another `<li>`.

Rows have a fixed height, based on `lines`. If you don't set `lines`, it comes from whether there's an `overline` and `supporting`. Long text isn't truncated and can overflow into the next row. To truncate a headline:

```css
ul :global(.body) {
  min-width: 0;
}
ul :global(.headline) {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
```

Minimal demo:

```svelte
<ul>
  <ListItem headline="Hello" />
  <ListItem headline="Hello" />
</ul>
```

Full demo:

```use
ListItem
Checkbox
Divider
```

```ts
const headline = "Hello";

let lines: "1" | "2" | "3" = $state("1");
let type: "div" | "button" | "label" | "a" = $state("div");

let supporting = $derived(
  lines == "1"
    ? undefined
    : lines == "2"
      ? "Welcome to ZomboCom!"
      : "Welcome to ZomboCom! Anything is possible at ZomboCom! You can do anything at ZomboCom!",
);
```

```svelte
<label>
  <Arrows list={["1", "2", "3"]} bind:value={lines} />
  {lines}
  {lines == "1" ? "line" : "lines"}
</label>
<label>
  <Arrows list={["div", "button", "label", "a"]} bind:value={type} />
  {"<" + type + ">"}
</label>
{#snippet demo()}
  {#snippet leading()}
    {#if type == "label"}
      <div class="box-wrapper">
        <Checkbox><input type="checkbox" /></Checkbox>
      </div>
    {:else}
      <Icon icon={iconCircle} />
    {/if}
  {/snippet}
  <ListItem
    {leading}
    {headline}
    {supporting}
    lines={+lines}
    {...type == "label"
      ? { label: true }
      : type == "button"
        ? { onclick: () => {} }
        : type == "a"
          ? { href: "https://example.com" }
          : {}}
  />
  <Divider />
  <ListItem
    {leading}
    {headline}
    {supporting}
    lines={+lines}
    {...type == "label"
      ? { label: true }
      : type == "button"
        ? { onclick: () => {} }
        : type == "a"
          ? { href: "https://example.com" }
          : {}}
  />
{/snippet}

<style>
  .box-wrapper {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 1.5rem;
    height: 1.5rem;
  }
</style>
```

## Menu

> Warning: Not updated to M3 Expressive

Notes:

A Menu is only the surface: it doesn't open, close or position itself. For a button with a menu, use a SplitButton, or put the Menu in a `<details>` with a Button as its `<summary>`:

```svelte
<details bind:open>
  <Button summary variant="text" iconType="full" aria-label="More">
    <Icon icon={iconMoreVert} />
  </Button>
  <div style="position: absolute">
    <Menu>
      <MenuItem onclick={() => (open = false)}>Share</MenuItem>
    </Menu>
  </div>
</details>
```

Minimal demo:

```svelte
<Menu>
  <MenuItem icon={iconCircle}>Alpha</MenuItem>
  <MenuItem icon={iconSquare}>Beta</MenuItem>
  <MenuItem icon={iconTriangle}>Charlie</MenuItem>
</Menu>
```

Full demo:

```use
Menu
MenuItem
```

```ts
let icons = $state(false);
```

```svelte
<label>
  <Switch bind:checked={icons} />
  {icons ? "Icons" : "No icons"}
</label>
{#snippet demo()}
  <Menu>
    <MenuItem icon={icons ? iconCircle : undefined} onclick={() => {}}>Alpha</MenuItem>
    <MenuItem icon={icons ? iconSquare : undefined} onclick={() => {}}>Beta</MenuItem>
    <MenuItem icon={icons ? iconTriangle : undefined} disabled onclick={() => {}}>Charlie</MenuItem>
  </Menu>
{/snippet}
```

## Bottom sheet

Minimal demo:

```svelte
{#if open}
  <BottomSheet close={() => (open = false)}>Hello</BottomSheet>
{/if}
```

Full demo:

```use
Button
BottomSheet
```

```ts
let open = $state(false);
```

```svelte
{#snippet demo()}
  <Button variant="tonal" onclick={() => (open = true)}>Open</Button>
  {#if open}
    <BottomSheet close={() => (open = false)}>
      {"Anything is possible at ZomboCom! You can do anything at ZomboCom! The infinite is possible at ZomboCom! The unattainable is unknown at ZomboCom! ".repeat(
        20,
      )}
    </BottomSheet>
  {/if}
{/snippet}
```

## Dialog

Notes:

The `buttons` snippet is inside a `<form method="dialog">`. A Button without `onclick` closes the dialog. A Button with `onclick` doesn't, so set `open = false` yourself.

Don't pass `ontoggle`: it replaces the handler that keeps `bind:open` in sync.

For a form, put a real `<form>` in the dialog and point the submit Button at it, so Enter submits too:

```svelte
<Dialog headline="Add a plant" bind:open>
  <form id="add-plant" onsubmit={add}>
    <TextField label="Name" bind:value={name} />
  </form>
  {#snippet buttons()}
    <Button variant="text" onclick={() => (open = false)}>Cancel</Button>
    <Button form="add-plant">Add</Button>
  {/snippet}
</Dialog>
```

`add` should call `event.preventDefault()` and set `open = false`.

Minimal demo:

```svelte
<Dialog headline="Hello" bind:open>
  I'm alive
  {#snippet buttons()}
    <Button variant="tonal">OK</Button>
  {/snippet}
</Dialog>
```

Full demo:

```use
Button
Dialog
```

```ts
let open = $state(false);
```

```svelte
{#snippet demo()}
  <Button variant="tonal" onclick={() => (open = true)}>Open</Button>
  <Dialog icon={iconCircle} headline="Hello" bind:open>
    Anything is possible at ZomboCom! You can do anything at ZomboCom! The infinite is possible at
    ZomboCom! The unattainable is unknown at ZomboCom!
    {#snippet buttons()}
      <Button variant="tonal">OK</Button>
    {/snippet}
  </Dialog>
{/snippet}
```

## Snackbar

Notes:

Render one `<Snackbar />`, usually in your root layout, then call `snackbar(message, actions, closable, timeout)` from anywhere.

- `actions`: buttons, as `{ Undo: () => restore() }`
- `closable`: shows a close button
- `timeout`: milliseconds. The default is 4 seconds, and `-1` means it stays until closed.

Set `--m3v-bottom-offset` to lift snackbars above a FAB or bottom navigation.

Minimal demo:

```svelte
<script lang="ts">
  import { snackbar } from "m3-svelte";
</script>

<Button variant="tonal" onclick={() => snackbar("Hello", undefined, true)}>Show</Button>
<Snackbar />
```

Full demo:

```use
Button
Snackbar
```

```ts
import { snackbar } from "#lib/containers/Snackbar.svelte";
```

```svelte
{#snippet demo()}
  <Button variant="tonal" onclick={() => snackbar("Hello", undefined, true)}>Show</Button>
{/snippet}
```

## Checkbox

Minimal demo:

```svelte
<label>
  <Checkbox>
    <input type="checkbox" bind:checked={on} />
  </Checkbox>
</label>
```

Full demo:

```use
Checkbox
```

```ts
let enabled = $state(true);
```

```svelte
<label>
  <Switch bind:checked={enabled} />
  {enabled ? "Enabled" : "Disabled"}
</label>
{#snippet demo()}
  <label>
    <Checkbox>
      <input type="checkbox" checked disabled={!enabled} />
    </Checkbox>
  </label>
{/snippet}
```

## Chip

Minimal demo:

```svelte
<Chip variant="general" icon={iconCircle} onclick={() => alert("!")}>Hello</Chip>
```

Full demo:

```use
Chip
```

```ts
let style: "input" | "assist" | "assist elevated" | "general" | "general elevated" =
  $state("input");
let iconType: "none" | "left" | "right" = $state("none");
let enabled = $state(true);
let selected = $state(false);
```

```svelte
<label>
  <Arrows
    list={["input", "assist", "assist elevated", "general", "general elevated"]}
    bind:value={style}
  />
  {style[0].toUpperCase() + style.slice(1)}
</label>
<label>
  <Arrows list={["none", "left", "right"]} bind:value={iconType} />
  {iconType == "none" ? "No icon" : iconType == "left" ? "Left icon" : "Right icon"}
</label>
<label>
  <Switch bind:checked={enabled} />
  {enabled ? "Enabled" : "Disabled"}
</label>

{#snippet demo()}
  <div>
    <Chip
      variant={style.startsWith("assist")
        ? "assist"
        : style.startsWith("general")
          ? "general"
          : "input"}
      elevated={style.endsWith("elevated")}
      icon={iconType == "left" ? iconCircle : undefined}
      trailingIcon={iconType == "right" ? iconSquare : undefined}
      disabled={!enabled}
      {selected}
      onclick={() => (selected = !selected)}
    >
      Hello
    </Chip>
  </div>
{/snippet}
```

## Progress

Notes:

The wavy bars are SVGs whose `width` and `height` props only set the viewBox, so they scale with CSS instead of having a fixed size. To size one, style the SVG, like `.player :global(svg[role="progressbar"]) { width: 100%; }`, and set `width` near its rendered width in pixels so the wave and stroke keep their proportions.

Minimal demo:

```svelte
<LinearProgress percent={60} title="Loading data" />
<LinearProgressEstimate sToHalfway={2} title="Loading data" />
<WavyLinearProgress percent={60} title="Loading data" />
<WavyLinearProgressEstimate sToHalfway={2} title="Loading data" />
<CircularProgress percent={60} title="Loading data" />
<CircularProgressEstimate sToHalfway={2} title="Loading data" />
```

Full demo:

```use
LinearProgress
LinearProgressEstimate
WavyLinearProgress
WavyLinearProgressEstimate
CircularProgress
CircularProgressEstimate
Button
Slider
```

```ts
let type: "linear" | "linear-wavy" | "circular" = $state("linear");
let estimate = $state(false);
let thick = $state(false);
let percent = $state(10);
```

```svelte
<label>
  <Arrows list={["linear", "linear-wavy", "circular"]} bind:value={type} />
  {type[0].toUpperCase() + type.slice(1).replace("-", " ")}
</label>
<label>
  <Switch bind:checked={thick} />
  {thick ? "Thicker" : "Thinner"}
</label>
<label>
  <Switch bind:checked={estimate} />
  {estimate ? "Estimated" : "Percent"}
</label>
{#if !estimate}
  <Slider bind:value={percent} endStops={false} format={(n) => `${n.toFixed(0)}%`} />
{/if}

{#snippet demo()}
  {#if estimate && type == "linear"}
    <LinearProgressEstimate sToHalfway={2} height={thick ? 8 : undefined} title="Loading data" />
  {:else if estimate && type == "linear-wavy"}
    <WavyLinearProgressEstimate
      height={thick ? 14 : undefined}
      thickness={thick ? 8 : undefined}
      title="Loading data"
    />
  {:else if estimate && type == "circular"}
    <CircularProgressEstimate
      sToHalfway={2}
      thickness={thick ? 8 : undefined}
      title="Loading data"
    />
  {:else if type == "linear"}
    <LinearProgress {percent} height={thick ? 8 : undefined} title="Loading data" />
  {:else if type == "linear-wavy"}
    <WavyLinearProgress
      {percent}
      height={thick ? 14 : undefined}
      thickness={thick ? 8 : undefined}
      title="Loading data"
    />
  {:else if type == "circular"}
    <CircularProgress {percent} thickness={thick ? 8 : undefined} title="Loading data" />
  {/if}
{/snippet}

<style>
  #estimate-toggle {
    display: none;
  }
</style>
```

## Loading

Minimal demo:

```svelte
<LoadingIndicator />
```

Full demo:

```use
LoadingIndicator
```

```ts
let container = $state(false);
```

```svelte
<label>
  <Switch bind:checked={container} />
  {container ? "Contained" : "Raw"}
</label>

{#snippet demo()}
  <LoadingIndicator {container} />
{/snippet}
```

## Radio

Minimal demo:

```svelte
<label>
  <RadioAnim1><input type="radio" name="stuff" value="one" bind:group={stuff} /></RadioAnim1>
</label>
```

Full demo:

```use
RadioAnim1
RadioAnim2
RadioAnim3
```

```ts
let animation: "1" | "2" | "3" = $state("1");
let enabled = $state(true);

let Component = $derived(
  animation == "1" ? RadioAnim1 : animation == "2" ? RadioAnim2 : RadioAnim3,
);
```

```svelte
<label>
  <Arrows list={["1", "2", "3"]} bind:value={animation} />
  Animation {animation}
</label>
<label>
  <Switch bind:checked={enabled} />
  {enabled ? "Enabled" : "Disabled"}
</label>

{#snippet demo()}
  <div style:display="flex" style:gap="0.5rem">
    <label>
      <Component>
        <input type="radio" name="radio" checked disabled={!enabled} />
      </Component>
    </label>
    <label>
      <Component>
        <input type="radio" name="radio" disabled={!enabled} />
      </Component>
    </label>
    <label>
      <Component>
        <input type="radio" name="radio" disabled={!enabled} />
      </Component>
    </label>
  </div>
{/snippet}
```

## Select

Minimal demo:

```svelte
<Select
  label="Select"
  options={[
    { text: "A", value: "a" },
    { text: "B", value: "b" },
  ]}
  bind:value
/>
```

Full demo:

```use
Select
SelectOutlined
```

```ts
let variant: "filled" | "outlined" = $state("filled");
let icons = $state(false);
let enabled = $state(true);
let options = $derived([
  { icon: icons ? iconCircle : undefined, text: "Alpha", value: "alpha" },
  { icon: icons ? iconSquare : undefined, text: "Beta", value: "beta" },
  { icon: icons ? iconTriangle : undefined, text: "Charlie", value: "charlie" },
]);
```

```svelte
<label>
  <Arrows list={["filled", "outlined"]} bind:value={variant} />
  {variant[0].toUpperCase() + variant.slice(1)}
</label>
<label>
  <Switch bind:checked={icons} />
  {icons ? "Icons" : "No icons"}
</label>
<label>
  <Switch bind:checked={enabled} />
  {enabled ? "Enabled" : "Disabled"}
</label>

{#snippet demo()}
  {#if variant === "filled"}
    <Select label="Select" {options} disabled={!enabled} value="alpha" />
  {:else}
    <SelectOutlined label="Select" {options} disabled={!enabled} value="alpha" />
  {/if}
{/snippet}
```

## Slider

Minimal demo:

```svelte
<Slider bind:value={n} />
```

Full demo:

```use
Slider
```

```ts
let precision = $state<"continuous" | "discrete" | "discrete-stops">("continuous");
const sizes = ["xs", "s", "m", "l", "xl"] as const;
const sizeLabels = ["Extra small", "Small", "Medium", "Large", "Extra large"] as const;
let sizeIndex = $state(0);
let trailingIcon = $state<boolean>(false);
let leadingIcon = $state<boolean>(false);
let endStops = $state<boolean>(true);
let enabled = $state<boolean>(true);
let vertical = $state<boolean>(false);
```

```svelte
<label>
  <Arrows list={["continuous", "discrete", "discrete-stops"]} bind:value={precision} />
  {precision == "continuous"
    ? "Continuous"
    : precision == "discrete"
      ? "Discrete"
      : "Discrete (stops)"}
</label>
<Slider bind:value={sizeIndex} min={0} max={4} step={1} stops format={(n) => sizeLabels[n]} />
<label>
  <Switch bind:checked={enabled} />
  {enabled ? "Enabled" : "Disabled"}
</label>
<label>
  <Switch bind:checked={vertical} />
  {vertical ? "Vertical" : "Horizontal"}
</label>
{#if sizeIndex > 1}
  <label>
    <Switch bind:checked={leadingIcon} />
    {leadingIcon ? "Leading icon" : "No leading icon"}
  </label>
  <label>
    <Switch bind:checked={trailingIcon} />
    {trailingIcon ? "Trailing icon" : "No trailing icon"}
  </label>
{/if}
{#if precision != "discrete-stops" && !trailingIcon}
  <label>
    <Switch bind:checked={endStops} />
    {endStops ? "Endstops" : "No endstops"}
  </label>
{/if}

{#snippet demo()}
  <Slider
    step={precision == "continuous" ? "any" : 10}
    value={10}
    disabled={!enabled}
    size={sizes[sizeIndex]}
    {vertical}
    stops={precision == "discrete-stops"}
    {endStops}
    leadingIcon={leadingIcon ? iconCircle : undefined}
    trailingIcon={trailingIcon ? iconSquare : undefined}
  />
{/snippet}
```

## Switch

Minimal demo:

```svelte
<label>
  <Switch bind:checked={on} />
</label>
```

Full demo:

```use
Switch
```

```ts
let icons: "checked" | "both" | "none" = $state("checked");
let enabled = $state(true);
```

```svelte
<label>
  <Arrows list={["checked", "both", "none"]} bind:value={icons} />
  {icons == "checked" ? "Checked icon" : icons == "both" ? "Both icons" : "No icons"}
</label>
<label>
  <Switch bind:checked={enabled} />
  {enabled ? "Enabled" : "Disabled"}
</label>

{#snippet demo()}
  <label>
    <Switch disabled={!enabled} {icons} />
  </label>
{/snippet}
```

## Text field

Notes:

`enter` runs when the user presses Enter in the field. Inside a Dialog, use a `<form>` instead; see the Dialog page.

Other attributes, like `type` and `min`, go on the `<input>`. `trailing` is a button: `trailing={{ icon: iconAdd, onclick: add }}`.

Minimal demo:

```svelte
<TextField label="Field" bind:value={text} />
```

Full demo:

```use
TextField
TextFieldOutlined
TextFieldMultiline
TextFieldOutlinedMultiline
```

```ts
let type: "filled" | "filled_multiline" | "outlined" | "outlined_multiline" = $state("filled");
let option: "text" | "password" | "number" | "file" = $state("text");
let leadingIcon = $state(false);
let trailingIcon = $state(false);
let errored = $state(false);
let enabled = $state(true);
```

```svelte
<label>
  <Arrows
    list={["filled", "filled_multiline", "outlined", "outlined_multiline"]}
    bind:value={type}
  />
  {type == "filled"
    ? "Filled"
    : type == "filled_multiline"
      ? "Filled multiline"
      : type == "outlined"
        ? "Outlined"
        : "Outlined multiline"}
</label>
<label>
  <Arrows list={["text", "password", "number", "file"]} bind:value={option} />
  {option == "text"
    ? "Text"
    : option == "password"
      ? "Password"
      : option == "number"
        ? "Number"
        : "File"}
</label>
<label>
  <Switch bind:checked={leadingIcon} />
  {leadingIcon ? "Leading icon" : "No leading icon"}
</label>
<label>
  <Switch bind:checked={trailingIcon} />
  {trailingIcon ? "Trailing icon" : "No trailing icon"}
</label>
<label>
  <Switch bind:checked={errored} />
  {errored ? "Errored" : "Not errored"}
</label>
<label>
  <Switch bind:checked={enabled} />
  {enabled ? "Enabled" : "Disabled"}
</label>

{#snippet demo()}
  {#if type === "filled"}
    <TextField
      label="Field"
      leadingIcon={leadingIcon ? iconCircle : undefined}
      trailing={trailingIcon ? { icon: iconSquare, onclick: () => {} } : undefined}
      error={errored}
      disabled={!enabled}
      type={option}
    />
  {:else if type === "outlined"}
    <TextFieldOutlined
      label="Field"
      leadingIcon={leadingIcon ? iconCircle : undefined}
      trailing={trailingIcon ? { icon: iconSquare, onclick: () => {} } : undefined}
      error={errored}
      disabled={!enabled}
      type={option}
    />
  {:else if type === "filled_multiline"}
    <TextFieldMultiline
      label="Field"
      leadingIcon={leadingIcon ? iconCircle : undefined}
      error={errored}
      disabled={!enabled}
    />
  {:else if type === "outlined_multiline"}
    <TextFieldOutlinedMultiline
      label="Field"
      leadingIcon={leadingIcon ? iconCircle : undefined}
      error={errored}
      disabled={!enabled}
    />
  {/if}
{/snippet}
```

## Date field

Minimal demo:

```svelte
<DateField label="Date" bind:value />
<DateFieldOutlined label="Date" bind:value />
```

Full demo:

```use
DateField
DateFieldOutlined
```

```ts
let variant: "filled" | "outlined" = $state("filled");
let enabled = $state(true);
let errored = $state(false);
```

```svelte
<label>
  <Arrows list={["filled", "outlined"]} bind:value={variant} />
  {variant[0].toUpperCase() + variant.slice(1)}
</label>
<label>
  <Switch bind:checked={errored} />
  {errored ? "Errored" : "Not errored"}
</label>
<label>
  <Switch bind:checked={enabled} />
  {enabled ? "Enabled" : "Disabled"}
</label>

{#snippet demo()}
  {#if variant === "filled"}
    <DateField label="Date" disabled={!enabled} error={errored} />
  {:else}
    <DateFieldOutlined label="Date" disabled={!enabled} error={errored} />
  {/if}
{/snippet}
```

## Time picker

Minimal demo:

```svelte
{#if open}
  <TimePickerDial {time} setTime={(t) => (time = t)} close={() => (open = false)} />
{/if}
```

Full demo:

```use
TimePickerDial
Button
```

```ts
let time = $state("09:30");
let open = $state(false);
```

```svelte
{#snippet demo()}
  <Button variant="tonal" onclick={() => (open = true)}>
    {time ? `Time: ${time}` : "Pick a time"}
  </Button>
  {#if open}
    <TimePickerDial {time} clearable setTime={(t) => (time = t)} close={() => (open = false)} />
  {/if}
{/snippet}
```

## Tabs

Minimal demo:

```svelte
<Tabs
  items={[
    { name: "A", value: "a" },
    { name: "B", value: "b" },
  ]}
  bind:tab
/>
```

Full demo:

```use
Tabs
VariableTabs
```

```ts
let type: "primary" | "secondary" = $state("primary");
let icons = $state(false);
let variable = $state(false);
let tab = $state("hello");

let items = $derived(
  icons
    ? [
        { icon: iconCircle, name: "Hello", value: "hello" },
        { icon: iconSquare, name: "World", value: "world" },
        { icon: iconTriangle, name: "The longest item", value: "long" },
      ]
    : [
        { name: "Hello", value: "hello" },
        { name: "World", value: "world" },
        { name: "The longest item", value: "long" },
      ],
);
```

```svelte
<label>
  <Arrows list={["primary", "secondary"]} bind:value={type} />
  {type == "primary" ? "Primary" : "Secondary"}
</label>
<label>
  <Switch bind:checked={icons} />
  {icons ? "Icons" : "No icons"}
</label>
<label>
  <Switch bind:checked={variable} />
  {variable ? "Variable" : "Fixed"}
</label>

{#snippet demo()}
  {#if variable}
    <VariableTabs bind:tab secondary={type == "secondary"} {items} />
  {:else}
    <Tabs bind:tab secondary={type == "secondary"} {items} />
  {/if}
{/snippet}
```

## Nav for C/M/L/X

Notes:

This is your app's main navigation: use it instead of building a nav bar, rail or drawer yourself. With `variant="auto"` on the `NavCMLX` and every `NavCMLXItem`, it follows Material 3's window sizes: a bottom bar below 52.5rem, a rail from 52.5rem, and an expanded rail from 100rem. It doesn't place itself, so lay out the page around it:

```svelte
<script>
  import { page } from "$app/state";
  import { NavCMLX, NavCMLXItem } from "m3-svelte";
  import iconHome from "@ktibow/iconset-material-symbols/home";
  import iconSettings from "@ktibow/iconset-material-symbols/settings";

  let { children } = $props();
  const items = [
    { href: "/", text: "Home", icon: iconHome },
    { href: "/settings", text: "Settings", icon: iconSettings },
  ];
</script>

<div class="app">
  <NavCMLX variant="auto">
    {#each items as { href, text, icon }}
      <NavCMLXItem variant="auto" {href} {text} {icon} selected={page.url.pathname == href} />
    {/each}
  </NavCMLX>
  <main>{@render children()}</main>
</div>

<style>
  .app {
    display: flex;
    flex-direction: column-reverse;
    height: 100dvh;
    --m3v-bottom-offset: 5rem;
  }
  main {
    flex: 1;
    overflow-y: auto;
  }
  @media (width >= 52.5rem) {
    .app {
      flex-direction: row;
      --m3v-bottom-offset: 0;
    }
  }
</style>
```

With `href`, an item is a link. Without it, an item is a button that's disabled while `selected`. For a collapsible rail with a FAB and a menu button, use Navigation Rail.

Minimal demo:

```svelte
<NavCMLX variant="auto">
  <NavCMLXItem
    variant="auto"
    icon={iconCircle}
    text="A"
    selected={$page.url.pathname == "/a"}
    href="/a"
  />
  <NavCMLXItem
    variant="auto"
    icon={iconSquare}
    text="B"
    selected={$page.url.pathname == "/b"}
    href="/b"
  />
</NavCMLX>
```

Full demo:

```use
NavCMLX
NavCMLXItem
```

```ts
let variant: "compact" | "medium" | "large" | "extra-large" | "auto" = $state("auto");
let item = $state("a");
```

```svelte
<label>
  <Arrows
    list={["compact", "medium", "large", "extra-large", "auto"]}
    bind:value={variant}
    initialIndex={4}
  />
  {variant[0].toUpperCase() + variant.slice(1).replace("-", " ")}
</label>
{#snippet demo()}
  <div class="nav-demo">
    <NavCMLX {variant}>
      <NavCMLXItem
        {variant}
        icon={iconCircle}
        text="Alpha"
        selected={item == "a"}
        onclick={() => (item = "a")}
      />
      <NavCMLXItem
        {variant}
        icon={iconSquare}
        text="Beta"
        selected={item == "b"}
        onclick={() => (item = "b")}
      />
      <NavCMLXItem
        {variant}
        icon={iconTriangle}
        text="Charlie"
        selected={item == "c"}
        onclick={() => (item = "c")}
      />
    </NavCMLX>
  </div>
{/snippet}

<style>
  .nav-demo {
    display: grid;
    place-content: center;
  }
</style>
```

## Navigation Rail

Notes:

This is Material 3 Expressive's rail: it collapses to icons, expands to show labels, and can hold a FAB. Use it instead of building a rail yourself. If you want a bottom bar on phones and a rail on bigger windows, use Nav for C/M/L/X instead.

It takes the height of its parent and doesn't position itself, so put it in a full-height row next to your content:

```svelte
<div class="app">
  <NavigationRail>
    <NavigationRailItem label="Home" icon={iconHome} href="/" active={page.url.pathname == "/"} />
    <NavigationRailItem
      label="Settings"
      icon={iconSettings}
      href="/settings"
      active={page.url.pathname == "/settings"}
    />
  </NavigationRail>
  <main>{@render children()}</main>
</div>

<style>
  .app {
    display: flex;
    height: 100dvh;
  }
  main {
    flex: 1;
    overflow-y: auto;
  }
</style>
```

- `collapse`: `"normal"` shows a menu button that expands it, `"full"` hides the rail until that button is pressed, and `"no"` removes the button
- `modal`: when expanded, the rail covers the content with a scrim instead of pushing it. Escape and clicking the scrim close it.
- `bind:open`: whether it's expanded
- `iconType`: `"left"` shows icons with labels, `"full"` shows only icons
- An item is a link with `href`, and a button otherwise. Mark the current one with `active`.

Minimal demo:

```svelte
<NavigationRail>
  {#snippet fab(open)}
    <FAB
      color="primary-container"
      text={open ? "Label" : undefined}
      elevation="none"
      onclick={() => alert("!")}
    />
  {/snippet}

  <NavigationRailItem label="Label" icon={iconStars} active />

  <NavigationRailItem label="Label" icon={iconStarsOutline} />

  <NavigationRailItem label="Label" icon={addBadge(iconStarsOutline, 3)} />

  <NavigationRailItem label="Label" icon={addBadge(iconStarsOutline)} />
</NavigationRail>
```

Full demo:

```use
FAB
NavigationRail
NavigationRailItem
```

```ts
import iconCircleFilled from "@ktibow/iconset-material-symbols/circle";
import iconEdit from "@ktibow/iconset-material-symbols/edit";
import { addBadge } from "#lib/misc/badge.js";

let collapse: "full" | "normal" | "no" = $state("normal");
let alignment: "top" | "center" = $state("center");
let iconType: "full" | "left" = $state("left");
let modal = $state(false);
let open = $state(false);
```

```svelte
<label>
  <Switch bind:checked={modal} />
  {modal ? "Modal" : "Normal"}
</label>
<label>
  <Arrows list={["left", "full"]} bind:value={iconType} />
  {iconType == "left" ? "Icon and text" : "Icon"}
</label>
<label>
  <Arrows list={["top", "center"]} bind:value={alignment} />
  {alignment == "top" ? "Top" : "Center"}
</label>
<label>
  <Arrows list={["normal", "full", "no"]} bind:value={collapse} />
  {collapse == "normal" ? "Collapse" : collapse == "full" ? "Fully collapse" : "Don't collapse"}
</label>

{#snippet demo()}
  <NavigationRail {collapse} {alignment} {iconType} {modal} {open}>
    {#snippet fab(open)}
      <FAB
        color="primary-container"
        icon={iconEdit}
        text={open ? "Label" : undefined}
        elevation="none"
        onclick={() => {}}
      />
    {/snippet}
    <NavigationRailItem label="Label" icon={iconCircleFilled} active />
    <NavigationRailItem label="Label" icon={addBadge(iconTriangle, 3)} />
  </NavigationRail>
{/snippet}
```

## UI transitions

Minimal demo:

```svelte
<script>
  import { containerTransform, sharedAxisTransition } from "m3-svelte";
</script>
```

Full demo:

```use
Button
```

```ts
import { containerTransform, sharedAxisTransition } from "#lib/misc/animation.js";
let mode: "X" | "Y" | "Z" | "container" = $state("X");
let affected = $state(false);
const [send, receive] = containerTransform({ duration: 1000 });
```

```svelte
<label>
  <Arrows list={["X", "Y", "Z", "container"]} bind:value={mode} />
  {mode[0].toUpperCase() + mode.slice(1)}
</label>

{#snippet demo()}
  <article>
    {#if mode == "container"}
      {#if affected}
        <div class="expanded" in:receive={{ key: "container" }} out:send={{ key: "container" }}>
          <p>More info now!</p>
          <button onclick={() => (affected = false)}>Close</button>
        </div>
      {:else}
        <button
          class="btn"
          onclick={() => (affected = true)}
          in:receive={{ key: "container" }}
          out:send={{ key: "container" }}
        >
          Click
        </button>
      {/if}
    {:else if mode == "Z"}
      {#if affected}
        <div
          class="pane"
          in:sharedAxisTransition={{
            direction: "Z",
            leaving: false,
          }}
          out:sharedAxisTransition={{
            direction: "Z",
            leaving: true,
          }}
        >
          <Button onclick={() => (affected = false)}>Beta</Button>
        </div>
      {:else}
        <div
          class="pane"
          in:sharedAxisTransition={{
            direction: "Z",
            leaving: false,
          }}
          out:sharedAxisTransition={{
            direction: "Z",
            leaving: true,
          }}
        >
          <Button onclick={() => (affected = true)}>Alpha</Button>
        </div>
      {/if}
    {:else if affected}
      <div
        class="pane"
        transition:sharedAxisTransition={{
          direction: mode,
          rightSeam: false,
        }}
      >
        <Button onclick={() => (affected = false)}>Beta</Button>
      </div>
    {:else}
      <div
        class="pane"
        transition:sharedAxisTransition={{
          direction: mode,
          rightSeam: true,
        }}
      >
        <Button onclick={() => (affected = true)}>Alpha</Button>
      </div>
    {/if}
  </article>
{/snippet}

<style>
  article {
    display: grid;
    height: 4rem;
    > * {
      grid-column: 1;
      grid-row: 1;
    }
  }
  .pane {
    display: grid;
    place-items: center;
    background-color: var(--m3c-surface);
    overflow: hidden;
  }
  .btn {
    @apply --m3-label-large;
    display: flex;
    align-items: center;
    place-self: center;

    background-color: var(--m3c-primary);
    color: var(--m3c-on-primary);
    border: none;
    height: 2.5rem;
    border-radius: 1.25rem;
    padding: 0 1rem;
    cursor: pointer;
  }
  .expanded {
    display: flex;
    flex-direction: column;
    padding: 0.5rem;
    border-radius: 0.5rem;
    background-image: linear-gradient(
      to bottom right,
      var(--m3c-primary-container-subtle),
      var(--m3c-tertiary-container-subtle)
    );
    > p {
      margin: 0;
    }
    > button {
      background-color: unset;
      border: none;
      padding: 0;
      margin: 0;
      font: unset;
      font-weight: bold;
      text-align: start;
      cursor: pointer;
    }
  }
</style>
```

## Layer

Minimal demo:

```svelte
<script>
  // you may need to import "m3-svelte/etc/layer"
</script>

<button class="m3-layer">Hello</button>
```

Full demo:

```use

```

```ts

```

```svelte
{#snippet demo()}
  <button class="m3-layer layer-demo" role="presentation"></button>
  <style>
    .layer-demo {
      min-height: 10rem;
      border-radius: 1rem;
      position: relative;
      border: none;
      cursor: pointer;
      background-color: transparent;
    }
  </style>
{/snippet}
```

## Icons

Notes:

Each icon is a file in `@ktibow/iconset-material-symbols`, named after its Material Symbol in kebab-case. To search, run `ls node_modules/@ktibow/iconset-material-symbols | grep water`.

The plain name, like `home`, is filled. Add `-outline` for the outlined style. `-rounded` and `-sharp` are other styles, and combine as `-outline-rounded`.

Minimal demo:

```svelte
<script>
  import iconCircle from "@ktibow/iconset-material-symbols/circle-outline";
</script>

<Icon icon={iconCircle} />
```

Full demo:

```use
Icon
Slider
```

```ts
let size = $state(24);
```

```svelte
<Slider bind:value={size} min={16} max={96} format={(n) => n.toFixed(0) + "px"} />

{#snippet demo()}
  <div
    style:display="flex"
    style:gap="1rem"
    style:align-items="center"
    style:justify-content="center"
  >
    <Icon icon={iconCircle} {size} />
    <Icon icon={iconSquare} {size} />
    <Icon icon={iconTriangle} {size} />
  </div>
{/snippet}
```

## Shapes

Minimal demo:

```svelte
<script>
  import { squarePath } from "m3-svelte";
</script>

<!-- go use it in an svg -->
```

Full demo:

```use
Button
```

```ts
import iconGo from "@ktibow/iconset-material-symbols/arrow-forward-rounded";
import * as _paths from "#lib/misc/shapes.js";
import * as _pathsAnimatable from "#lib/misc/shapesAnimatable.js";
import * as _pathsAnimatableSmall from "#lib/misc/shapesAnimatableSmall.js";
import { snackbar } from "#lib/containers/Snackbar.svelte";
import ShapeSelector from "/src/routes/ShapeSelector.svelte";

const paths = _paths as Record<string, string>;
const pathsAnimatable = _pathsAnimatable as Record<string, string>;
const pathsAnimatableSmall = _pathsAnimatableSmall as Record<string, string>;
let shape = $state("pathArch");
let mode: "normal" | "animatable" | "animatable small" = $state("normal");
```

```svelte
<ShapeSelector bind:shape />
<label>
  <Arrows list={["normal", "animatable", "animatable small"]} bind:value={mode} />
  {mode[0].toUpperCase() + mode.slice(1)} paths
</label>

{#snippet demo()}
  {@const d =
    mode == "animatable small"
      ? pathsAnimatableSmall[shape.replace("path", "pathAnimatableSmall")]
      : mode == "animatable"
        ? pathsAnimatable[shape.replace("path", "pathAnimatable")]
        : paths[shape]}
  {#if d}
    <svg
      width="4rem"
      height="4rem"
      style:margin="auto"
      viewBox={mode == "animatable small" ? "0 0 48 48" : "0 0 380 380"}
    >
      <path class="shape" {d} fill="var(--m3c-primary)" />
    </svg>
  {:else}
    <p
      style:display="flex"
      style:align-items="center"
      style:justify-content="center"
      style:height="4rem"
      style:margin="0"
    >
      this shape-settings combination is unavailable
    </p>
  {/if}
{/snippet}

<style>
  path.shape {
    transition: d 200ms;
  }
</style>
```
