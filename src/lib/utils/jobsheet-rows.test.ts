/**
 * Standalone test for the old jobsheet's shared helpers (no test framework).
 * Run: npx tsx src/lib/utils/jobsheet-rows.test.ts
 * Exits 1 on any failure. Values are from the real 2026-11-11 data pull
 * (phone numbers made up).
 */
import { sheetTime, crewLine, parseWeek, type SheetJob } from './jobsheet-rows'

let failures = 0
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`  ✓ ${name}`)
  else { console.error(`  ✗ ${name}\n      expected: ${e}\n      actual:   ${a}`); failures++ }
}

const owl: SheetJob = { id: 'owl', date: '2026-11-11', date_end: '2026-11-11', time_start: '11:00:00', time_end: '18:00:00',
  punctuality: 'flexible', project_title: 'OWL OPTICS PTE LTD - VISUAL REFRESH FW2026', client: 'Luxottica',
  description: 'VISUAL  REFRESH\n(CONFIRMED)', location: '9 KING ALBERT PARK #01-51/52 KAP MALL', client_poc_name: 'Li Min',
  client_poc_phone: '9123 4567', salesName: 'Nicholas',
  crew: { drivers: [{ name: 'CK', you: false }], support: [{ name: 'Razu', you: false }], externals: [] } }
const prism: SheetJob = { ...owl, id: 'prism', date: '2026-11-12', date_end: null, time_start: '16:00:00', time_end: null, punctuality: 'strict',
  project_title: 'PRISM+ Tech Show Sticker Installation', description: null, client_poc_phone: null,
  crew: { drivers: [{ name: 'Xiao Yi', you: false }], support: [{ name: 'Zhang Xing', you: false }, { name: 'Hai Long', you: false }], externals: [{ name: 'Ah Seng Signs', you: false }] } }
check('time range', sheetTime('11:00:00', '18:00:00'), '11:00 AM - 6:00 PM')
check('time start only', sheetTime('16:00:00', null), '4:00 PM')
check('time past midnight', sheetTime('23:45:00', '05:00:00'), '11:45 PM - 5:00 AM')
check('time midnight', sheetTime('00:00', null), '12:00 AM')
check('no time', sheetTime(null, null), '')
check('crew order drivers+support+externals', crewLine(prism.crew), 'Xiao Yi+Zhang Xing+Hai Long+Ah Seng Signs')
check('week ok (Monday)', parseWeek('2026-11-09'), '2026-11-09')
check('week not Monday', parseWeek('2026-11-10'), null)
check('week not a date', parseWeek('2026-02-30'), null)
check('week junk', parseWeek(['2026-11-09']), null)

if (failures) { console.error(`\n${failures} failure(s)`); process.exit(1) }
console.log('\nAll jobsheet-rows checks passed')
