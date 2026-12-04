/**
 * Standalone test for the header that names a file on a signed link.
 * Run: npx tsx src/lib/storage/content-disposition.test.ts
 * Exits 1 on any failure.
 *
 * Nic, 2026-12-03: Download saved a random code instead of `IMG_4108.jpeg`.
 */
import { contentDisposition } from './content-disposition'

let failures = 0
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`  ✓ ${name}`)
  else { console.error(`  ✗ ${name}\n      expected: ${e}\n      actual:   ${a}`); failures++ }
}

check('attachment names the file exactly',
  contentDisposition('IMG_4108.jpeg', 'attachment'), "attachment; filename*=UTF-8''IMG_4108.jpeg")
check('inline stays inline (previews depend on it)',
  contentDisposition('IMG_4108.jpeg', 'inline').startsWith('inline; '), true)

const odd = "现场 (final) #2's.jpg"
const tail = contentDisposition(odd, 'attachment').split("UTF-8''")[1]
check("no raw space ' ( ) * # in the encoded name", /[ '()*#]/.test(tail), false)
check('decodes back to exactly the uploaded name', decodeURIComponent(tail), odd)

if (failures) { console.error(`\n${failures} failed`); process.exit(1) }
console.log('\nall passed')
