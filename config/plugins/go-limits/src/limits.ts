// Shared, dependency-free helpers used by the server, TUI and Desktop GUI
// parts of the plugin. No OpenCode imports here so every bundle can use it.

export type Meter = {
  percent: number
  limited: boolean
  resetsAt: number
}

export type Go = {
  rolling: Meter
  weekly: Meter
  monthly: Meter
}

export type Budget = {
  id: string
  limit: number
  spent: number
  scope: "each" | "combined"
  per: "set" | "model"
  coverage: "all" | "models"
  models: Array<{ providerID: string; modelID: string; name?: string; spent?: number }>
  vendors: string[]
  picked: boolean
  shared: boolean
  resetsAt: number
}

export type Limits = {
  workspace: { id: string; name?: string; usageURL: string; source?: "console" | "go-key" }
  go?: Go
  budgets: Budget[]
}

export type Phase = "loading" | "ready" | "error"
export type Tone = "ok" | "warn" | "danger"

export const TONE_COLOR: Record<Tone, string> = {
  ok: "#7ec699",
  warn: "#e5c07b",
  danger: "#e06c75",
}

export const TONE_GRADIENT: Record<Tone, string> = {
  ok: "linear-gradient(90deg, #3fb27f, #86e0b4)",
  warn: "linear-gradient(90deg, #d99a2b, #f3d37a)",
  danger: "linear-gradient(90deg, #d94f5c, #f39191)",
}

export function tone(percent: number, limited = false): Tone {
  if (limited || percent >= 90) return "danger"
  if (percent >= 70) return "warn"
  return "ok"
}

/** Unicode progress bar for terminal surfaces. */
export function bar(percent: number, width = 8): string {
  const p = Math.max(0, Math.min(100, Math.round(percent)))
  const filled = Math.round((p / 100) * width)
  return "█".repeat(filled) + "░".repeat(width - filled)
}

export const money = (value: number): string => "$" + value.toFixed(2)

export function resetIn(timestamp: number): string {
  if (!timestamp) return "-"
  const diff = timestamp - Date.now()
  if (diff <= 0) return "now"
  const minutes = Math.round(diff / 60_000)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours}h`
  return `${Math.round(hours / 24)}d`
}

function meter(m: Meter | undefined): string {
  if (!m) return "-"
  return `${Math.round(m.percent)}%${m.limited ? "!" : ""}`
}

/**
 * Reads the OpenCode Go API key from OpenCode's own credential configuration
 * and asks Console for the live allowance. Never returns or logs the key.
 */
export async function fetchGoAllowance(client: any): Promise<{ go?: Go; error?: string }> {
  try {
    let key: string | undefined

    // Normal client: the OpenCode API exposes stored credentials.
    try {
      const response = await client.credential?.list()
      const creds: any[] = response?.data ?? []
      const credential = creds.find((c) => c?.integrationID === "opencode-go" && c?.active !== false)
      key = credential?.value?.key
    } catch {
      // Server plugin context may only expose the integration helpers below.
    }

    // Server plugin context: resolve the active Go connection.
    if (!key && client.integration?.connection?.active) {
      const connection = await client.integration.connection.active("opencode-go")
      if (connection) {
        const resolved: any = await client.integration.connection.resolve(connection)
        key = resolved?.key
      }
    }

    if (!key) return { error: "Go key not configured (run /connect → OpenCode Go)" }

    const res = await fetch("https://opencode.ai/inference/go/v1/usage", {
      headers: { Authorization: `Bearer ${key}` },
    })
    if (res.status === 401) return { error: "Go key rejected (401)" }
    if (res.status === 403) return { error: "No active Go subscription (403)" }
    if (!res.ok) return { error: `Go usage API HTTP ${res.status}` }

    const json: any = await res.json()
    const usage = json?.usage
    if (!usage) return { error: json?.error?.message || "Malformed Go usage response" }

    const toMeter = (raw: any): Meter => ({
      percent: Number(raw?.percent ?? 0),
      limited: raw?.status === "rate-limited",
      resetsAt: raw?.resetsAt ? Date.parse(raw.resetsAt) : 0,
    })

    return {
      go: {
        rolling: toMeter(usage.rolling),
        weekly: toMeter(usage.weekly),
        monthly: toMeter(usage.monthly),
      },
    }
  } catch {
    return { error: "Go usage API unavailable" }
  }
}

/** Combine Console budgets (signed-in workspaces) with the Go key allowance. */
export async function loadLimits(client: any): Promise<{ data: Limits | null; error?: string }> {
  let consoleData: Limits | null = null
  try {
    const response: any = await client.experimental.usage.limits({})
    consoleData = response?.data ?? null
  } catch {
    // Not signed in / endpoint disabled — the Go key still gives us the meters.
  }

  const { go, error } = await fetchGoAllowance(client)

  if (consoleData) return { data: { ...consoleData, go: go ?? consoleData.go }, error }
  if (go) {
    return {
      data: {
        workspace: {
          id: "go-key",
          name: "OpenCode Go (API key)",
          usageURL: "https://opencode.ai/console/go",
          source: "go-key",
        },
        go,
        budgets: [],
      },
      error,
    }
  }
  return { data: null, error }
}

/** Very short label for the GUI composer pill and titlebar item. */
export function compactLine(data: Limits | null, phase: Phase): string {
  if (phase === "loading") return "GO …"
  if (phase === "error") return "GO offline"
  const go = data?.go
  if (!go) return "GO —"
  const p = (m: Meter) => Math.round(m.percent)
  return `GO ${bar(go.rolling.percent, 4)} ${p(go.rolling)}/${p(go.weekly)}/${p(go.monthly)}%`
}

/** One-line summary with progress bars for the TUI footer. */
export function statusLine(data: Limits | null, phase: Phase): string {
  if (phase === "loading") return "GO …"
  if (phase === "error") return "GO: offline"
  if (!data) return "GO: no key"

  const go = data.go
  if (!go) return "GO: no allowance"

  const seg = (label: string, m: Meter) => `${label} ${bar(m.percent, 5)} ${meter(m)}`
  return `GO ${seg("5h", go.rolling)} · ${seg("7d", go.weekly)} · ${seg("30d", go.monthly)}`
}

/** Full multi-line report for /limits and the GUI side panel. */
export function details(data: Limits | null, phase: Phase, error = ""): string {
  if (phase === "loading") return "Loading OpenCode Go limits..."
  if (phase === "error") return `Could not load usage limits.\n${error}`.trim()
  if (!data) {
    return [
      "No OpenCode Go key and no Console workspace are configured.",
      "Run /connect → OpenCode Go, or sign in to OpenCode Console.",
      error,
    ]
      .filter(Boolean)
      .join("\n")
  }

  const lines: string[] = []
  lines.push(`Source: ${data.workspace?.name || data.workspace?.id || "-"}`)
  lines.push("")

  if (data.go) {
    lines.push("OpenCode Go allowance")
    const row = (label: string, m: Meter) =>
      `  ${label.padEnd(8)} ${bar(m.percent, 12)} ${Math.round(m.percent)}% used  ·  resets in ${resetIn(m.resetsAt)}${m.limited ? "  ·  LIMITED" : ""}`
    lines.push(row("rolling", data.go.rolling))
    lines.push(row("weekly", data.go.weekly))
    lines.push(row("monthly", data.go.monthly))
  } else {
    lines.push("OpenCode Go allowance: not available")
  }

  lines.push("")
  const budgets = data.budgets ?? []
  if (budgets.length === 0) {
    lines.push(
      data.workspace?.source === "go-key"
        ? "Console budgets: sign in to Console to see them"
        : "Console budgets: none",
    )
  } else {
    lines.push("Console budgets")
    for (const b of budgets) {
      const models = (b.models || [])
        .map((m) => m.name || `${m.providerID}/${m.modelID}`)
        .slice(0, 3)
        .join(", ")
      lines.push(
        `  ${money(b.spent)} / ${money(b.limit)}  ·  ${b.scope}/${b.per}/${b.coverage}` +
          `  ·  resets in ${resetIn(b.resetsAt)}` +
          (b.shared ? "  ·  shared" : "") +
          (models ? `\n     ${models}` : ""),
      )
    }
  }

  if (error) {
    lines.push("")
    lines.push(`Note: ${error}`)
  }
  if (data.workspace?.usageURL) {
    lines.push("")
    lines.push(`Usage: ${data.workspace.usageURL}`)
  }

  return lines.join("\n")
}
