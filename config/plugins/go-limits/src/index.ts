import { Plugin } from "@opencode/plugin"
import { loadLimits } from "./limits"
import { GoLimits } from "./rpc"

export default Plugin.define({
  id: "go-limits",
  async setup(ctx) {
    await ctx.rpc.register(GoLimits, {
      usage: async () => {
        const result = await loadLimits(ctx)
        return { json: JSON.stringify(result) }
      },
    })
  },
})
