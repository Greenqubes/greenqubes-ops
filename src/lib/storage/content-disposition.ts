// The header that names a file on a signed link. `inline` keeps in-tab
// previews (PDF/image) working; `attachment` makes the browser save it.
// filename* (RFC 5987) because names may contain Chinese characters or spaces.
export function contentDisposition(filename: string, mode: 'inline' | 'attachment'): string {
  const encoded = encodeURIComponent(filename)
    .replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())
  return `${mode}; filename*=UTF-8''${encoded}`
}
