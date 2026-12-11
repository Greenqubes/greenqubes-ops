/**
 * Standalone test for the Admin → Storage rules: what counts as a video /
 * photo / document, which completed jobs are past the keep-for period, and
 * which files admin may delete. Run: npx tsx src/lib/utils/storage-rules.test.ts
 * Exits 1 on any failure.
 */
import { storageTypeOf, summarise, isPastKeep, adminMayDelete, formatBytes, HEAVY_BYTES } from './storage-rules'

let failures = 0
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`  ✓ ${name}`)
  else { console.error(`  ✗ ${name}\n      expected: ${e}\n      actual:   ${a}`); failures++ }
}
const MB = 1024 ** 2, GB = 1024 ** 3

console.log('types')
check('a phone photo, capitals and all', storageTypeOf('IMG_4108.JPEG'), 'photo')
check('a phone video', storageTypeOf('walk.MOV'), 'video')
check('client artwork', storageTypeOf('artwork-final.ai'), 'document')
check('no ending', storageTypeOf('README'), 'other')
check('a storage key', storageTypeOf('jobs/2026_x_ab12cd34/completion/9f2c.mp4'), 'video')

console.log('summary')
check('adds up by type and in total',
  summarise([{ key: 'a.mp4', size: 10 }, { key: 'b.jpg', size: 5 }, { key: 'c.mp4', size: 1 }, { key: 'd', size: 2 }]),
  { totalBytes: 18, byType: { video: 11, photo: 5, document: 0, other: 2 } })

console.log('keep-for')
const now = '2026-12-03T00:00:00Z'
check('completed just over 5 years ago: past',
  isPastKeep({ status: 'completed', completed_at: '2021-12-02T00:00:00Z' }, '5y', now), true)
check('one day inside 5 years: kept',
  isPastKeep({ status: 'completed', completed_at: '2021-12-04T00:00:00Z' }, '5y', now), false)
check('completed but no completion date: never cleaned',
  isPastKeep({ status: 'completed', completed_at: null }, '5y', now), false)
check('not completed, however old: never cleaned',
  isPastKeep({ status: 'scheduled', completed_at: '2015-01-01T00:00:00Z' }, '5y', now), false)
check('keep-for = Never: nothing is cleaned',
  isPastKeep({ status: 'completed', completed_at: '2015-01-01T00:00:00Z' }, 'never', now), false)
check('1 year setting',
  isPastKeep({ status: 'completed', completed_at: '2025-06-01T00:00:00Z' }, '1y', now), true)

console.log('admin delete')
check('the last completion photo of a completed job is protected',
  adminMayDelete({ fileKind: 'completion', jobStatus: 'completed', otherCompletionFiles: 0 }), false)
check('…not when another completion file remains',
  adminMayDelete({ fileKind: 'completion', jobStatus: 'completed', otherCompletionFiles: 1 }), true)
check('a job not completed', adminMayDelete({ fileKind: 'completion', jobStatus: 'scheduled', otherCompletionFiles: 0 }), true)
check('any other kind of file', adminMayDelete({ fileKind: 'attachment', jobStatus: 'completed', otherCompletionFiles: 0 }), true)

console.log('sizes')
check('megabytes', formatBytes(640 * MB), '640 MB')
check('gigabytes, one decimal', formatBytes(1.2 * GB), '1.2 GB')
check('small', formatBytes(0), '0 MB')
check('heavy starts above 50 MB', HEAVY_BYTES, 50 * MB)

if (failures) { console.error(`\n${failures} failed`); process.exit(1) }
console.log('\nall passed')
