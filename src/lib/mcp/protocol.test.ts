/**
 * Standalone test for the outside-assistant connector's wire rules.
 * Run: npx tsx src/lib/mcp/protocol.test.ts
 * Exits 1 on any failure.
 */

import { handleRpc, emailAllowed, MCP_TOOLS } from './protocol'

let failures = 0
function check(name: string, actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) { console.log(`  ✓ ${name}`) }
  else { console.error(`  ✗ ${name}\n      expected: ${JSON.stringify(expected)}\n      actual:   ${JSON.stringify(actual)}`); failures++ }
}

type Body = { id?: unknown; result?: Record<string, unknown>; error?: { code: number } }
const calls: Array<{ name: string; args: unknown }> = []
const tool = async (name: string, args: unknown) => { calls.push({ name, args }); return { content: 'ok', isError: false } }
const rpc = async (msg: unknown) => { const r = await handleRpc(msg, tool); return { status: r.status, body: r.body as Body | undefined } }

async function main() {
  console.log('who may connect')
  check('nobody when the list is unset',  emailAllowed('a@x.com', undefined), false)
  check('nobody when the list is empty',  emailAllowed('a@x.com', ' , '), false)
  check('no email is never allowed',      emailAllowed(null, 'a@x.com'), false)
  check('listed email, any capitals',     emailAllowed('A@X.com', 'b@x.com, a@x.COM'), true)
  check('unlisted email',                 emailAllowed('c@x.com', 'b@x.com,a@x.com'), false)
  check('part of an email does not pass', emailAllowed('a@x.co', 'a@x.com'), false)

  console.log('tools offered')
  check('all seven tools', MCP_TOOLS.map((t) => t.name), [
    'search_knowledge', 'get_schedule', 'find_jobs', 'get_job', 'get_team_workload', 'check_clashes', 'create_pending_job',
  ])
  const create = MCP_TOOLS.find((t) => t.name === 'create_pending_job')!
  check('create job offers no file filing', 'files' in create.inputSchema.properties, false)
  check('create job keeps its other fields', 'client' in create.inputSchema.properties, true)

  console.log('messages')
  const init = await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } })
  check('initialize echoes a known version', init.body?.result?.protocolVersion, '2025-03-26')
  const initNew = await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2099-01-01' } })
  check('initialize answers an unknown version with ours', initNew.body?.result?.protocolVersion, '2025-11-25')
  check('notification gets 202 and no body', await rpc({ jsonrpc: '2.0', method: 'notifications/initialized' }), { status: 202 })
  check('ping', (await rpc({ jsonrpc: '2.0', id: 'p', method: 'ping' })).body, { jsonrpc: '2.0', id: 'p', result: {} })
  const list = await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
  check('tools/list returns the tools', (list.body?.result?.tools as unknown[]).length, 7)

  const call = await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'find_jobs', arguments: { query: 'x' } } })
  check('tools/call runs the tool', calls, [{ name: 'find_jobs', args: { query: 'x' } }])
  check('tools/call wraps the answer', call.body?.result, { content: [{ type: 'text', text: 'ok' }], isError: false })

  calls.length = 0
  const unknown = await rpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'web_search', arguments: {} } })
  check('unknown tool is refused', unknown.body?.error?.code, -32602)
  check('unknown tool never runs', calls.length, 0)
  check('unknown method', (await rpc({ jsonrpc: '2.0', id: 5, method: 'resources/list' })).body?.error?.code, -32601)
  check('not a message', (await rpc([1, 2])).status, 400)
  check('wrong jsonrpc', (await rpc({ id: 1, method: 'ping' })).status, 400)

  if (failures > 0) { console.error(`\n${failures} failure(s)`); process.exit(1) }
  console.log('\nAll connector checks passed')
}
main()
