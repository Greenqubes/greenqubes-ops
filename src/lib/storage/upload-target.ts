/**
 * Whether a storage key sits inside one job's own folder. The chunked-upload
 * route takes the key from the request body on every call, so this is what
 * stops a caller signing, joining or cancelling pieces in another job.
 * Strict: exact folder, a file inside it, no empty / `.` / `..` segment.
 */
export function keyInJobFolder(key: string, folder: string): boolean {
  if (!folder || !key.startsWith(`jobs/${folder}/`)) return false
  return key.split('/').every(s => s !== '' && s !== '.' && s !== '..')
}
