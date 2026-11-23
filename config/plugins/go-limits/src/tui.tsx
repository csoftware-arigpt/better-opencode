import { Plugin } from "@opencode/plugin/tui"
import { createSignal, For, Show } from "solid-js"
import { loadRemoteLimits } from "./client"
import {
  bar,
  details,
  statusLine,
  TONE_COLOR,
  tone,
  type Limits,
  type Meter,
  type Phase,
} from "./limits"

const REFRESH_MS = 60_000

export default Plugin.define({
  id: "go-limits.cli",

  setup(context: any) {
    const [limits, setLimits] = createSignal<Limits | null>(null)
    const [phase, setPhase] = createSignal<Phase>("loading")
    const [error, setError] = createSignal("")
    let lastFetch = 0

    const refresh = async (force = false) => {
      if (!force && Date.now() - lastFetch < 10_000) return
      lastFetch = Date.now()
      try {
        const result = await loadRemoteLimits(context.client)
        setLimits(result.data)
        setError(result.error ?? "")
        setPhase(result.data ? "ready" : "error")
      } catch (e: any) {
        setError(e?.message ?? String(e))
        setPhase("error")
      }
    }

    void refresh(true)
    const timer = setInterval(() => void refresh(true), REFRESH_MS)
    let stopUsage: (() => void) | undefined
    try {
      stopUsage = context.data.on("session.usage.updated", () => void refresh())
    } catch {
      // Event name may differ between releases; polling still keeps data fresh.
    }

    context.ui.slot({
      append: "home.footer.status",
      render: () => <Status limits={limits()} phase={phase()} />,
    })

    context.keymap.layer(() => ({
      mode: "global",
      priority: 5,
      commands: [
        {
          id: "go-limits.show",
          title: "OpenCode Go limits",
          group: "Go limits",
          palette: true,
          slash: { name: "limits", aliases: ["quota", "go"] },
          run: () =>
            void context.ui.dialog.alert({
              title: "OpenCode Go / Console limits",
              message: details(limits(), phase(), error()),
            }),
        },
        {
          id: "go-limits.refresh",
          title: "Refresh OpenCode Go limits",
          group: "Go limits",
          palette: true,
          run: () => void refresh(true),
        },
      ],
    }))

    return () => {
      clearInterval(timer)
      stopUsage?.()
    }
  },
})

function Status(props: { limits: Limits | null; phase: Phase }) {
  const meters = (): Array<{ label: string; meter: Meter }> => {
    const go = props.limits?.go
    if (!go) return []
    return [
      { label: "5h", meter: go.rolling },
      { label: "7d", meter: go.weekly },
      { label: "30d", meter: go.monthly },
    ]
  }

  return (
    <Show
      when={meters().length > 0}
      fallback={<text fg="#7f848e">{statusLine(props.limits, props.phase)}</text>}
    >
      <box flexDirection="row">
        <text fg="#7f848e">GO </text>
        <For each={meters()}>
          {(item) => (
            <text fg={TONE_COLOR[tone(item.meter.percent, item.meter.limited)]}>
              {`${item.label} ${bar(item.meter.percent, 5)} ${Math.round(item.meter.percent)}%  `}
            </text>
          )}
        </For>
      </box>
    </Show>
  )
}
