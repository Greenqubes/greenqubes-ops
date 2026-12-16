/**
 * Run: npx tsx src/lib/utils/stall-guard.test.ts
 * A real local server stands in for the assistant: one that never answers,
 * one that goes quiet halfway, and one that is slow but keeps pinging.
 */
import assert from 'node:assert/strict'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { stallGuard } from './stall-guard'

const LIMIT = 300

async function read(url: string, stopAfter?: number) {
  const controller = new AbortController()
  const guard = stallGuard(controller, LIMIT)
  if (stopAfter) setTimeout(() => controller.abort(), stopAfter)
  let text = ''
  try {
    const res = await fetch(url, { signal: controller.signal })
    const reader = res.body!.getReader()
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      guard.beat()
      text += new TextDecoder().decode(value)
    }
    return { text, failed: false, stalled: guard.stalled() }
  } catch {
    return { text, failed: true, stalled: guard.stalled() }
  } finally {
    guard.stop()
  }
}

async function main() {
  const server = http.createServer((req, res) => {
    if (req.url === '/silent') return
    res.write('start ')
    if (req.url === '/half') return
    let n = 0
    const id = setInterval(() => {
      res.write(': ping ')
      if (++n === 8) { clearInterval(id); res.end('end') }
    }, 100)
  })
  await new Promise<void>(r => server.listen(0, r))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  const silent = await read(`${base}/silent`)
  assert.deepEqual([silent.failed, silent.stalled], [true, true], 'never answers → gives up')

  const half = await read(`${base}/half`)
  assert.deepEqual([half.text, half.stalled], ['start ', true], 'goes quiet halfway → gives up')

  const slow = await read(`${base}/slow`) // ~800ms total, well past LIMIT
  assert.deepEqual([slow.failed, slow.stalled], [false, false], 'slow but pinging → left alone')
  assert.ok(slow.text.endsWith('end'))

  const stopped = await read(`${base}/silent`, 50)
  assert.deepEqual([stopped.failed, stopped.stalled], [true, false], 'user Stop is not a stall')

  server.closeAllConnections()
  server.close()
  console.log('stall-guard: all passed')
}

main().catch(e => { console.error(e); process.exit(1) })
