/** Aborts `controller` when `beat()` has not been called for `ms`.
 *  `stalled()` tells that apart from the user pressing Stop. */
export function stallGuard(controller: AbortController, ms: number) {
  let stalled = false
  let timer: ReturnType<typeof setTimeout>
  const stop = () => clearTimeout(timer)
  const beat = () => {
    clearTimeout(timer)
    timer = setTimeout(() => { stalled = true; controller.abort() }, ms)
  }
  beat()
  return { beat, stop, stalled: () => stalled }
}
