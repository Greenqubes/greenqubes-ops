/**
 * Standalone test for the soft design-brief nudge (no test framework).
 * Run: npx tsx src/lib/utils/design-brief-rules.test.ts
 * Exits 1 on any failure.
 */

import { briefNudgeNeeded, designerChoiceMade } from './design-brief-rules'

let failures = 0

function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expected)
  if (a === e) {
    console.log(`  ✓ ${name}`)
  } else {
    console.error(`  ✗ ${name}\n      expected: ${e}\n      actual:   ${a}`)
    failures++
  }
}

const nudge = (selected: string[], saved: string[], briefText: string) =>
  briefNudgeNeeded({ selectedDesignerIds: selected, savedDesignerIds: saved, briefText })

// OLD RULE (2026-08-18 → 2026-11-24): a hard block on scheduled jobs only.
check('adding a designer with no brief → ask', nudge(['d1'], [], ''), true)
check('whitespace does not count as a brief', nudge(['d1'], [], '   '), true)
check('brief written → no ask', nudge(['d1'], [], 'L3 atrium decals only'), false)
check('no designer → no ask', nudge([], [], ''), false)
// Briefed in person: once saved, later saves of the job do not ask again.
check('designer already on the job → no ask', nudge(['d1'], ['d1'], ''), false)
check('a second designer added → ask', nudge(['d1', 'd2'], ['d1'], ''), true)
check('removing a designer → no ask', nudge(['d1'], ['d1', 'd2'], ''), false)

// Leaving Drafts needs a designer or None (Nic, 2026-12-04).
check('nobody picked, None not tapped → blocked', designerChoiceMade(0, false), false)
check('a designer picked → ok', designerChoiceMade(1, false), true)
check('None tapped → ok', designerChoiceMade(0, true), true)

if (failures) {
  console.error(`\n${failures} test(s) FAILED`)
  process.exit(1)
}
console.log('\nAll tests passed')
