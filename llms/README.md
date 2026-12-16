# M3 Svelte reference

This is the Markdown reference for M3 Svelte, for coding agents and other tools. It installs with
the package, so you can read or grep it at `node_modules/m3-svelte/llms/`. For demos and the full
docs, see the [website](https://kendell.dev/m3-svelte/).

| Read this                                  | When you want to                                             |
| ------------------------------------------ | ------------------------------------------------------------ |
| [getting-started.md](./getting-started.md) | set up a project                                             |
| [theming.md](./theming.md)                 | make a color theme                                           |
| [customizing.md](./customizing.md)         | build your own components, use tokens, avoid common mistakes |
| [components/](#components)                 | use a specific component: examples, props, defaults          |
| [examples/](./examples/)                   | see whole apps: a todo list, a notes app, a docs site        |

**Use the components below instead of writing your own.** Before you build any piece of Material
UI, check the list. Navigation in particular is already here: use
[Nav for C/M/L/X](./components/nav-for-c-m-l-x.md) for an app's main navigation (a bottom bar on
phones, a rail on bigger windows) or [Navigation Rail](./components/navigation-rail.md) for a
collapsible rail. Don't hand-write a `<nav>` with your own buttons.

To find something, try `grep -ril "date picker" node_modules/m3-svelte/llms`.

## Components

Each page has a usage example, every option, and the props with their defaults.

<!-- components:start -->

- [Button](./components/button.md): Button
- [Connected buttons](./components/connected-buttons.md): ConnectedButtons
- [Split button](./components/split-button.md): SplitButton
- [FAB](./components/fab.md): FAB
- [Card](./components/card.md): Card
- [List](./components/list.md): ListItem, Divider
- [Menu](./components/menu.md): Menu, MenuItem
- [Bottom sheet](./components/bottom-sheet.md): BottomSheet
- [Dialog](./components/dialog.md): Dialog
- [Snackbar](./components/snackbar.md): Snackbar
- [Checkbox](./components/checkbox.md): Checkbox
- [Chip](./components/chip.md): Chip
- [Progress](./components/progress.md): LinearProgress, LinearProgressEstimate, WavyLinearProgress, WavyLinearProgressEstimate, CircularProgress, CircularProgressEstimate
- [Loading](./components/loading.md): LoadingIndicator
- [Radio](./components/radio.md): RadioAnim1, RadioAnim2, RadioAnim3
- [Select](./components/select.md): Select, SelectOutlined
- [Slider](./components/slider.md): Slider
- [Switch](./components/switch.md): Switch
- [Text field](./components/text-field.md): TextField, TextFieldOutlined, TextFieldMultiline, TextFieldOutlinedMultiline
- [Date field](./components/date-field.md): DateField, DateFieldOutlined
- [Time picker](./components/time-picker.md): TimePickerDial
- [Tabs](./components/tabs.md): Tabs, VariableTabs
- [Nav for C/M/L/X](./components/nav-for-c-m-l-x.md): NavCMLX, NavCMLXItem
- [Navigation Rail](./components/navigation-rail.md): NavigationRail, NavigationRailItem
- [UI transitions](./components/ui-transitions.md)
- [Layer](./components/layer.md)
- [Icons](./components/icons.md): Icon
- [Shapes](./components/shapes.md)

<!-- components:end -->
