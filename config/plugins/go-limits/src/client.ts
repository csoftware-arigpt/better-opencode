import { loadLimits } from "./limits"
import { GoLimits } from "./rpc"

/**
 * TUI and Desktop GUI read limits through the server plugin's RPC. The server
 * owns the OpenCode Go credential, so the token never reaches the UI bundle.
 * Falls back to a direct read for older/standalone setups.
 */
export async function loadRemoteLimits(client: any): Promise<{ data: any; error?: string }> {
  try {
    const response: any = await client.rpc(GoLimits).usage({})
    if (response?.json) return JSON.parse(response.json)
  } catch {
    // RPC not registered (e.g. server restarted) — try the direct route.
  }
  return loadLimits(client)
}
