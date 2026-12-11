/**
 * Standalone test for the job history lines (migration 0075).
 * Run: npx tsx src/lib/utils/job-history.test.ts
 * Exits 1 on any failure.
 */
import { historyText, historyWhen, type HistoryRow } from './job-history'

let failures = 0
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`  ✓ ${name}`)
  else { console.error(`  ✗ ${name}\n      expected: ${e}\n      actual:   ${a}`); failures++ }
}
const row = (field: string, old_value: string | null, new_value: string | null): HistoryRow =>
  ({ id: 'x', at: '2026-12-11T07:42:00Z', actor_name: 'Wei Qing', field, old_value, new_value })

check('date', historyText(row('date', '2026-12-12', '2026-12-14')), 'Date: 12 Dec 2026 → 14 Dec 2026')
check('date cleared', historyText(row('date', '2026-12-12', null)), 'Date: 12 Dec 2026 → —')
check('time', historyText(row('time_start', '09:00:00', '13:30:00')), 'Start time: 9:00 AM → 1:30 PM')
check('midnight and noon', historyText(row('time_end', '00:15:00', '12:00:00')), 'End time: 12:15 AM → 12:00 PM')
check('stage uses the stage name, not the raw status', historyText(row('status', 'awaiting_date', 'scheduled')), 'Stage: Ongoing → Scheduled')
check('raw pending is a Draft', historyText(row('status', 'pending', 'awaiting_date')), 'Stage: Draft → Ongoing')
check('draft to draft says nothing', historyText(row('status', 'pending', 'awaiting_approval')), null)
check('tick', historyText(row('do_issued', 'false', 'true')), 'DO issued: No → Yes')
check('long text is only "edited"', historyText(row('description', 'old words', 'new words')), 'Description edited')
check('crew added', historyText(row('driver', null, 'Xiao Yi')), 'Driver added: Xiao Yi')
check('crew removed', historyText(row('support', 'Ali B', null)), 'Support crew removed: Ali B')
check('suggestion', historyText(row('driver_suggested', null, 'CK')), 'Suggested driver added: CK')
check('design completed', historyText(row('design_completed_at', null, '2026-12-11T07:42:00Z')), 'Design completed')
check('design reopened', historyText(row('design_completed_at', '2026-12-11T07:42:00Z', null)), 'Design reopened')
check('restored', historyText(row('restored', null, null)), 'Restored from the Bin')
check('unknown field says nothing', historyText(row('lat', '1', '2')), null)
check('when is Singapore time', historyWhen('2026-12-11T07:42:00Z'), '11 Dec 2026, 3:42 PM')
check('when rolls the date over', historyWhen('2026-12-11T17:05:00Z'), '12 Dec 2026, 1:05 AM')

if (failures) { console.error(`\n${failures} failed`); process.exit(1) }
console.log('\nall passed')
