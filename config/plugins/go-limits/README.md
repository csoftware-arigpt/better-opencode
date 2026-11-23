# go-limits

Shows the **OpenCode Go** allowance in both OpenCode interfaces:

- **TUI** — coloured `rolling / weekly / monthly` bars in the footer and a `/limits` command.
- **Desktop GUI** — an HTML status strip at the bottom of the window and a side panel with full-size progress bars (`⌘⇧G` or **Settings → Shortcuts**).

## Credentials

This plugin stores **no keys**. It reads the active OpenCode Go credential that OpenCode itself already keeps in its own configuration (the one created by `/connect → OpenCode Go`), and asks the official endpoint:

```
GET https://opencode.ai/inference/go/v1/usage
Authorization: Bearer <key read from OpenCode config at runtime>
```

If no Go key is configured, the plugin shows a neutral `GO —` indicator instead. If OpenCode Console is signed in, Console budgets are shown as well.

## Layout

```
go-limits/
├── package.json              # exports: ".", "./tui", "./gui-experimental"
├── src/
│   ├── index.ts              # server part: RPC go-limits.usage
│   ├── rpc.ts                # RPC contract
│   ├── client.ts             # shared client helper
│   ├── limits.ts             # data fetch + formatters (no keys)
│   ├── tui.tsx               # TUI footer slot + /limits
│   └── gui.tsx               # window.bottom HTML slot + side panel
├── dist/gui-experimental.cjs # prebuilt GUI bundle
└── vite.config.ts            # rebuild: bun run build (after bun install)
```

The GUI bundle is committed prebuilt, so end users only need OpenCode itself. To rebuild after changing the sources:

```sh
cd config/plugins/go-limits
bun install
bun run build
```
