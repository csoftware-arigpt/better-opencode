import { Command, MenuItem, Panel, Plugin, Slot } from "@opencode/plugin/gui"
import { createSignal } from "solid-js"
import { loadRemoteLimits } from "./client"
import {
  details,
  resetIn,
  TONE_COLOR,
  TONE_GRADIENT,
  tone,
  type Limits,
  type Meter,
  type Phase,
} from "./limits"

const REFRESH_MS = 60_000

export default Plugin.define({
  i18n: {
    en: {
      "limits.title": "OpenCode Go limits",
      "limits.panel": "Go / Console",
      "limits.description": "OpenCode Go allowance and Console budgets",
      "limits.refresh": "Refresh Go limits",
    },
  },

  setup(ctx: any) {
    const [limits, setLimits] = createSignal<Limits | null>(null)
    const [phase, setPhase] = createSignal<Phase>("loading")
    const [error, setError] = createSignal("")

    const refresh = async () => {
      try {
        const result = await loadRemoteLimits(ctx.client)
        setLimits(result.data)
        setError(result.error ?? "")
        setPhase(result.data ? "ready" : "error")
      } catch (e: any) {
        setError(e?.message ?? String(e))
        setPhase("error")
      }
    }

    void refresh()
    const timer = setInterval(() => void refresh(), REFRESH_MS)

    const tab = {
      id: "main",
      get title() {
        return ctx.t("limits.panel")
      },
      closable: "compact" as const,
    }

    const openPanel = () => {
      const session = ctx.sessions.current()
      if (session) ctx.layout.open(`${ctx.id}:main`, session)
      else void ctx.dialogs.alert({ title: ctx.t("limits.title"), description: details(limits(), phase(), error()) })
    }

    ctx.add(Command, (): any => ({
      id: "show",
      title: ctx.t("limits.title"),
      description: ctx.t("limits.description"),
      keywords: "quota usage allowance budget go",
      group: "Go limits",
      section: "general",
      bind: "mod+shift+g",
      featured: true,
      run: openPanel,
    }))

    ctx.add(Command, (): any => ({
      id: "refresh",
      title: ctx.t("limits.refresh"),
      group: "Go limits",
      section: "general",
      run: () => void refresh(),
    }))

    ctx.add(MenuItem, (): any => ({
      menu: "session.panel",
      id: "show",
      title: ctx.t("limits.title"),
      icon: "status",
      order: 50,
      run: openPanel,
    }))

    ctx.add(Panel, {
      id: "main",
      region: "side",
      width: 380,
      list: (input: any) => (input.open.includes("main") ? [tab] : []),
      render: () => <LimitsView data={limits()} phase={phase()} error={error()} />,
    } satisfies any)

    // HTML status strip at the bottom of the window.
    ctx.add(Slot, {
      at: "window.bottom",
      order: 50,
      render: () => <BottomBar data={limits()} phase={phase()} onOpen={openPanel} />,
    })

    return () => clearInterval(timer)
  },
})

function LimitsView(props: { data: Limits | null; phase: Phase; error: string }) {
  const data = () => props.data
  const go = () => data()?.go

  return (
    <div style={{ padding: "18px 18px 22px", "font-size": "13px" }}>
      <div style={{ display: "flex", "align-items": "baseline", "justify-content": "space-between" }}>
        <div
          style={{
            "font-size": "11px",
            "text-transform": "uppercase",
            "letter-spacing": "0.12em",
            opacity: "0.55",
          }}
        >
          OpenCode Go
        </div>
        <div style={{ "font-size": "11px", opacity: "0.45" }}>{data()?.workspace?.name ?? "—"}</div>
      </div>

      <div style={{ "margin-top": "18px", display: "grid", gap: "20px" }}>
        {go() ? (
          <>
            <MeterBar label="Rolling" hint="5-hour window" meter={go()!.rolling} />
            <MeterBar label="Weekly" hint="Resets Monday 00:00 UTC" meter={go()!.weekly} />
            <MeterBar label="Monthly" hint="Billing period" meter={go()!.monthly} />
          </>
        ) : (
          <p style={{ opacity: "0.7" }}>No Go allowance available. Run /connect → OpenCode Go.</p>
        )}

        {!!data()?.budgets?.length && (
          <>
            <div
              style={{
                "font-size": "10px",
                "text-transform": "uppercase",
                "letter-spacing": "0.12em",
                opacity: "0.5",
                "border-top": "1px solid rgba(127,127,127,0.18)",
                "padding-top": "16px",
              }}
            >
              Console budgets
            </div>
            {data()!.budgets.map((b) => {
              const used = b.limit > 0 ? Math.min(100, (b.spent / b.limit) * 100) : 0
              return (
                <MeterBar
                  label={b.models?.map((m) => m.name || m.modelID).slice(0, 2).join(", ") || b.id}
                  meter={{ percent: used, limited: used >= 100, resetsAt: b.resetsAt }}
                  caption={`$${b.spent.toFixed(2)} / $${b.limit.toFixed(2)}`}
                />
              )
            })}
          </>
        )}
      </div>

      {props.error && (
        <p style={{ "margin-top": "18px", "font-size": "11px", opacity: "0.55" }}>{props.error}</p>
      )}

      {data()?.workspace?.usageURL && (
        <a
          href={data()!.workspace.usageURL}
          target="_blank"
          rel="noreferrer"
          style={{ display: "inline-block", "margin-top": "22px", "font-size": "12px", opacity: "0.8" }}
        >
          Open in Console ↗
        </a>
      )}
    </div>
  )
}

function MeterBar(props: { label: string; hint?: string; meter: Meter; caption?: string }) {
  const percent = () => Math.max(0, Math.min(100, Math.round(props.meter.percent)))
  const t = () => tone(props.meter.percent, props.meter.limited)
  const color = () => TONE_COLOR[t()]

  return (
    <div>
      <div style={{ display: "flex", "align-items": "flex-end", "justify-content": "space-between", "margin-bottom": "8px" }}>
        <div>
          <div style={{ "font-weight": 600, "font-size": "13px" }}>
            {props.label}
            {props.meter.limited && (
              <span
                style={{
                  "margin-left": "8px",
                  "font-size": "9px",
                  "text-transform": "uppercase",
                  "letter-spacing": "0.08em",
                  color: color(),
                }}
              >
                limited
              </span>
            )}
          </div>
          {props.hint && <div style={{ "font-size": "10px", opacity: "0.5", "margin-top": "2px" }}>{props.hint}</div>}
        </div>
        <div
          style={{
            "font-size": "22px",
            "font-weight": 650,
            "line-height": 1,
            "font-variant-numeric": "tabular-nums",
            color: color(),
          }}
        >
          {percent()}
          <span style={{ "font-size": "12px", opacity: 0.7 }}>%</span>
        </div>
      </div>

      <div
        style={{
          height: "8px",
          background: "rgba(127,127,127,0.16)",
          "border-radius": "999px",
          overflow: "hidden",
          "box-shadow": "inset 0 1px 2px rgba(0,0,0,0.25)",
        }}
      >
        <div
          style={{
            width: `${percent()}%`,
            height: "100%",
            background: TONE_GRADIENT[t()],
            "border-radius": "999px",
            "box-shadow": `0 0 12px ${color()}66`,
            transition: "width 400ms cubic-bezier(0.2, 0.8, 0.2, 1)",
          }}
        />
      </div>

      <div
        style={{
          "margin-top": "6px",
          display: "flex",
          "justify-content": "space-between",
          "font-size": "10px",
          opacity: 0.45,
          "font-variant-numeric": "tabular-nums",
        }}
      >
        <span>{props.caption ?? ""}</span>
        <span>resets in {resetIn(props.meter.resetsAt)}</span>
      </div>
    </div>
  )
}

/** HTML status strip rendered by the GUI's window.bottom slot. */
function BottomBar(props: { data: Limits | null; phase: Phase; onOpen: () => void }) {
  const meters = (): Array<{ label: string; meter: Meter }> => {
    const go = props.data?.go
    if (!go) return []
    return [
      { label: "5h", meter: go.rolling },
      { label: "7d", meter: go.weekly },
      { label: "30d", meter: go.monthly },
    ]
  }

  const level = () => {
    const list = meters()
    if (!list.length) return "ok" as const
    return list.reduce<"ok" | "warn" | "danger">((worst, item) => {
      const t = tone(item.meter.percent, item.meter.limited)
      return t === "danger" ? "danger" : t === "warn" && worst === "ok" ? "warn" : worst
    }, "ok")
  }

  return (
    <div
      style={{
        display: "flex",
        "align-items": "center",
        gap: "18px",
        padding: "9px 16px",
        "font-size": "11px",
        "font-variant-numeric": "tabular-nums",
        "border-top": "1px solid rgba(255,255,255,0.06)",
        background: "rgba(18,18,20,0.97)",
      }}
    >
      <div
        onClick={props.onOpen}
        style={{
          display: "flex",
          "align-items": "center",
          gap: "7px",
          "font-weight": 600,
          "letter-spacing": "0.10em",
          opacity: 0.75,
          cursor: "pointer",
        }}
      >
        <span
          style={{
            width: "6px",
            height: "6px",
            "border-radius": "50%",
            background: TONE_COLOR[level()],
            "box-shadow": `0 0 8px ${TONE_COLOR[level()]}88`,
          }}
        />
        GO
      </div>

      {meters().length ? (
        meters().map((item) => {
          const p = () => Math.max(0, Math.min(100, Math.round(item.meter.percent)))
          const t = () => tone(item.meter.percent, item.meter.limited)
          return (
            <div key={item.label} style={{ display: "flex", "align-items": "center", gap: "7px" }}>
              <span style={{ "font-size": "10px", opacity: 0.5 }}>{item.label}</span>
              <div
                style={{
                  width: "72px",
                  height: "6px",
                  "border-radius": "999px",
                  background: "rgba(127,127,127,0.28)",
                  overflow: "hidden",
                  "box-shadow": "inset 0 1px 2px rgba(0,0,0,0.3)",
                }}
              >
                <div
                  style={{
                    width: `${p()}%`,
                    height: "100%",
                    "border-radius": "999px",
                    background: TONE_GRADIENT[t()],
                    transition: "width 300ms ease",
                  }}
                />
              </div>
              <span style={{ color: TONE_COLOR[t()], "min-width": "28px" }}>{p()}%</span>
            </div>
          )
        })
      ) : (
        <span style={{ opacity: 0.55 }}>
          {props.phase === "loading" ? "загрузка…" : props.phase === "error" ? "нет данных" : "ключ не подключён"}
        </span>
      )}

      <div
        onClick={props.onOpen}
        style={{ "margin-left": "auto", opacity: 0.45, cursor: "pointer", "font-size": "10px" }}
      >
        details ↗
      </div>
    </div>
  )
}
