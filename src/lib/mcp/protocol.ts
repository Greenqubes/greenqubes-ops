import { TOOL_DEFINITIONS } from '../ai/tool-schemas'

// Pure module: the connector's wire rules (MCP over plain JSON-RPC, one answer per
// request, no sessions). No Supabase/Next imports, so the standalone test can run it.
// shortcut: hand-written for the four methods a tools-only server needs; switch to the
// official MCP SDK if resources, prompts or streaming are ever wanted.

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']

/** The in-app assistant's tools, in the shape an outside assistant expects. */
export const MCP_TOOLS = TOOL_DEFINITIONS.map((t) => {
  const properties = { ...(t.input_schema.properties as Record<string, unknown> | undefined) }
  // Chat attachments only exist inside the in-app assistant, so filing them is not offered.
  delete properties.files
  return { name: t.name, description: t.description, inputSchema: { ...t.input_schema, properties } }
})

/** Who may connect an outside assistant: a comma list of emails. Empty or unset = nobody. */
export function emailAllowed(email: string | null | undefined, list: string | undefined): boolean {
  if (!email) return false
  const allowed = (list ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
  return allowed.includes(email.trim().toLowerCase())
}

export interface ToolResult { content: string; isError: boolean }
export interface RpcReply { status: number; body?: unknown }

export async function handleRpc(
  msg: unknown,
  callTool: (name: string, args: unknown) => Promise<ToolResult>,
): Promise<RpcReply> {
  const m = msg as { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: Record<string, unknown> } | null
  if (!m || typeof m !== 'object' || Array.isArray(m) || m.jsonrpc !== '2.0' || typeof m.method !== 'string') {
    return { status: 400, body: { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } } }
  }
  // A message with no id is a notification: accepted, never answered.
  if (m.id === undefined || m.id === null) return { status: 202 }

  const result = (r: unknown): RpcReply => ({ status: 200, body: { jsonrpc: '2.0', id: m.id, result: r } })
  const error = (code: number, message: string): RpcReply =>
    ({ status: 200, body: { jsonrpc: '2.0', id: m.id, error: { code, message } } })

  switch (m.method) {
    case 'initialize': {
      const asked = m.params?.protocolVersion
      return result({
        protocolVersion: typeof asked === 'string' && VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities:    { tools: {} },
        serverInfo:      { name: 'greenqubes-ops', version: '1.0.0' },
      })
    }
    case 'ping':
      return result({})
    case 'tools/list':
      return result({ tools: MCP_TOOLS })
    case 'tools/call': {
      const name = m.params?.name
      if (typeof name !== 'string' || !MCP_TOOLS.some((t) => t.name === name)) {
        return error(-32602, `Unknown tool: ${String(name)}`)
      }
      const out = await callTool(name, m.params?.arguments)
      return result({ content: [{ type: 'text', text: out.content }], isError: out.isError })
    }
    default:
      return error(-32601, `Method not found: ${m.method}`)
  }
}
