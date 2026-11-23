import { Rpc } from "@opencode/plugin/rpc"

export const GoLimits = Rpc.define({
  id: "go-limits",
  methods: {
    usage: {
      input: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: { json: { type: "string" } },
        required: ["json"],
        additionalProperties: false,
      },
      errors: {},
    },
  },
  events: {},
})
