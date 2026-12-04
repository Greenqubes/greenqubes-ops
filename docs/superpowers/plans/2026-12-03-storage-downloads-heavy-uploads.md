# Straight Downloads, Gallery Share, Heavy Uploads, Admin Storage — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Downloads save straight to the device under the uploaded name, Gallery items can be shared to other apps, job files up to 5 GB upload in retried pieces, and admin gets a Storage tab with usage, heavy-file delete and a keep-for setting.

**Architecture:** Three parts, each shippable alone, in order. Part 1 adds an `attachment` mode to the existing signed-link route plus one client download helper and a Gallery share flow. Part 2 adds R2 multipart behind one new route and one shared client uploader that every job-file upload site calls. Part 3 adds pure storage rules, an admin route that lists the bucket live, a nightly clean-up cron, and a new Admin tab.

**Tech Stack:** Next.js app router, Supabase (session client for access checks, service client for writes), Cloudflare R2 through `@aws-sdk/client-s3` (already installed), Tailwind. Tests are standalone scripts run with `npx tsx <file>.test.ts`, exiting 1 on failure — follow `src/lib/utils/overdue.test.ts`.

**Spec:** `docs/superpowers/specs/2026-12-03-storage-downloads-heavy-uploads-design.md`

## Global Constraints

- No new vendor, no new npm dependency.
- No migration expected. If one turns out to be needed, claim its number first per CLAUDE.md (highest applied is 0073) and grant to `authenticated` + `service_role` in the same file.
- An uploaded file is never altered. Downloads and shares use `files.name` exactly; when it is null, the last segment of `r2_key`.
- Overlays sit at `z-[60]` or higher and below toasts (`z-[100]`); `src/components/toast-layer.test.ts` must stay green.
- Theme colours are bare `var()`: no slash-opacity on them. Dark overlay = `bg-black/60`.
- No emoji; icons are stroke-only (lucide, as the surrounding code uses).
- New user-facing strings go in `src/lib/i18n/en.ts` and `zh.ts` only. Dates and month names stay English.
- Admin gates use the REAL role (`users.role === 'admin'`), never `getEffectiveRole`.
- Any route that takes a job id or a storage key checks on the caller's session client that they can see the job before the service client or R2 is used.
- Read the response of everything that writes; a failed step throws or toasts its reason.
- Build in a worktree off `origin/dev` (a parallel session holds the main folder). Push to `dev` only when Nic says; `main` only on "push to main".
- Before each commit: `npm run type-check`, and run every test file the task touched.

## Review Focus

1. A file name with Chinese characters, spaces, quotes or `#` downloads under exactly that name (Task 1).
2. Sizes at the edges: 0 bytes, exactly 50 MB, 50 MB + 1 byte, exactly 5 GB, 5 GB + 1 byte (Task 5).
3. A part that keeps failing ends the upload with an error, aborts the multipart upload, and writes no `files` row (Tasks 6, 7).
4. A storage key the caller has no right to (another job's folder, `../`, another user's new-job holding area) is refused by the multipart route on every action, not just `create` (Task 6).
5. A part link that has expired, and a browser that under-declares the file size at `create`, do not get a file past the rules: the retry re-signs, and `complete` refuses over 5 GB (Tasks 6, 7).
6. A completed job with no `completed_at`, a job that is not completed, and keep-for = Never are never cleaned up (Task 8).

---

## Part 1 — Straight downloads and Gallery share

### Task 1: `attachment` mode on signed links

**Files:**
- Create: `src/lib/storage/content-disposition.ts`, `src/lib/storage/content-disposition.test.ts`
- Modify: `src/lib/storage/r2.ts` (`getDownloadUrl`, remove the local `contentDisposition`), `src/app/api/r2/download-url/route.ts`

**Interfaces:**
- Produces: `contentDisposition(filename: string, mode: 'inline' | 'attachment'): string`; `getDownloadUrl(key: string, filename?: string, download?: boolean): Promise<string>`; the route body gains optional `download?: boolean`.

- [ ] **Step 1: Write the failing test** — `content-disposition.test.ts` asserts:
  - `contentDisposition('IMG_4108.jpeg', 'attachment') === "attachment; filename*=UTF-8''IMG_4108.jpeg"`
  - `contentDisposition('IMG_4108.jpeg', 'inline')` starts with `inline; `
  - `contentDisposition("现场 (final) #2's.jpg", 'attachment')` contains no raw space, `'`, `(`, `)`, `*` or `#` after `UTF-8''`, and `decodeURIComponent` of that tail equals the input.
- [ ] **Step 2:** `npx tsx src/lib/storage/content-disposition.test.ts` → fails (module missing).
- [ ] **Step 3:** Move the existing function body from `r2.ts` into the new file, adding the `mode` parameter. `getDownloadUrl` passes `download ? 'attachment' : 'inline'`. A link with `download` and no filename still sets `attachment` using the key's last segment.
- [ ] **Step 4:** In the route, read `download` from the body and pass it to all three `getDownloadUrl` calls. Access checks unchanged.
- [ ] **Step 5:** Test passes; type-check clean. Commit `feat(files): signed links can ask the browser to save, not show`.

### Task 2: one Download helper, used by every Download button

**Files:**
- Create: `src/lib/storage/start-download.ts`
- Modify: `src/features/job-detail/gallery/useSignedUrls.ts` (`downloadFile`), `src/features/job-detail/ProductionReadySection.tsx` (`DownloadButton`), `src/features/job-detail/ChatSection.tsx` (`download`, ~line 163), `src/features/job-detail/AttachmentBuckets.tsx`, `src/features/job-detail/DesignBriefSection.tsx`

**Interfaces:**
- Consumes: route body `{ key, filename, download: true }`.
- Produces: `startDownload(key: string, filename: string): Promise<void>` — throws `Error(reason)` when the link request is not ok.

- [ ] **Step 1:** Implement `startDownload`: POST for the link, check `res.ok` (throw the server's `error` or the status), then load the link in a hidden `<iframe>` appended to `document.body` (removed after 60 s). Not a link click and not `location.assign`: the job form registers a `beforeunload` leave guard while it has unsaved edits (`JobDetailShell.tsx` ~1358), and a top-level navigation to the file would raise "Leave site?". Do not fetch the file into memory.
- [ ] **Step 2:** `downloadFile` in `useSignedUrls.ts` becomes a thin wrapper returning `true`/`false` around `startDownload`, so `MediaViewer`, `PdfViewer` and `GallerySection` need no edit. `saveFileToDevice` is untouched.
- [ ] **Step 3:** Replace the four other call sites. Rule for each file: a control whose label or icon is Download calls `startDownload` and toasts a failure with `showError`; a tap that opens a preview (image viewer, PDF, `window.open` for a link bucket entry, voice play, scan source) keeps its inline link. In `DesignBriefSection` the file row's `handleOpen` shows a Download icon → it becomes a download.
- [ ] **Step 4:** Verify by hand on the dev preview (desktop + Android): Download on a completion photo saves `IMG_xxxx.jpeg` with no new tab; the same with an unsaved edit on the job form shows no "Leave site?" prompt; tapping a Gallery tile still previews. Commit `fix(files): Download saves under the file's own name, no new tab`.

### Task 3: Gallery Share with a loading overlay

**Files:**
- Create: `src/lib/utils/share-rules.ts`, `src/lib/utils/share-rules.test.ts`, `src/features/job-detail/gallery/useShare.tsx` (hook + `ShareOverlay`)
- Modify: `src/features/job-detail/gallery/MediaViewer.tsx` (button beside Download, ~line 138), `src/features/job-detail/gallery/GallerySection.tsx` (Select bar beside batch Download, ~line 317), `src/features/job-detail/gallery/useSignedUrls.ts` (export the fetch-to-blob step), `en.ts`, `zh.ts`

**Interfaces:**
- Produces:
  - `SHARE_MAX_BYTES = 200 * 1024 * 1024`
  - `shareVerdict(bytes: number | null, runningTotal: number): 'ok' | 'too-big'` — `null` (no Content-Length) is `'ok'`; the caller re-checks with the blob's real size.
  - `fetchFileBlob(key: string, filename: string, signal?: AbortSignal): Promise<Blob>` in `useSignedUrls.ts`, used by both `saveFileToDevice` and share.
  - `useShare(lang): { canShare: boolean; share(items: { r2Key: string; name: string }[]): void; overlay: ReactNode }`

- [ ] **Step 1: Failing test** — `shareVerdict(SHARE_MAX_BYTES, 0) === 'ok'`, `shareVerdict(SHARE_MAX_BYTES + 1, 0) === 'too-big'`, `shareVerdict(null, 0) === 'ok'`, `shareVerdict(1, SHARE_MAX_BYTES) === 'too-big'`.
- [ ] **Step 2:** Run → fails. Implement. Run → passes.
- [ ] **Step 3:** `useShare`:
  - `canShare` is decided after mount (never during first render): `typeof navigator.share === 'function' && navigator.canShare?.({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] })`.
  - `share(items)` opens the overlay, fetches each item with one `AbortController`, checks `shareVerdict` on `Content-Length` before reading the body and again on `blob.size`, builds `File`s named exactly `name` with the blob's type, then calls `navigator.share({ files })`.
  - Too big → abort, close, `showError(t(lang,'shareTooBig'))`. Fetch failure → close and toast the reason. `AbortError` from the share sheet (user cancelled) → close silently. `NotAllowedError` (the tap was lost during the fetch, iOS) → keep the overlay and swap the spinner for a **Share now** button that calls `navigator.share` again with the files already in hand.
- [ ] **Step 4:** `ShareOverlay`: portalled to `<body>`, `fixed inset-0 z-[90] bg-black/60`, centred `Loader2` spinner, text `t(lang,'sharePreparing')`, a **Cancel** button (`shareCancel`) that aborts and closes. It captures pointer events so nothing behind is tappable. No click-outside-to-close.
- [ ] **Step 5:** Buttons render only when `canShare`. In the viewer: beside Download for images and videos (not voice, PDF, doc, link). In Select mode: beside the batch Download; it shares the ticked images and videos and ignores other kinds.
- [ ] **Step 6:** Strings — en: `galleryShare: 'Share'`, `sharePreparing: 'Preparing to share…'`, `shareCancel: 'Cancel'`, `shareNow: 'Share now'`, `shareTooBig: 'Too big to share (over 200 MB). Use Download instead.'`; zh equivalents.
- [ ] **Step 7:** `npx tsx src/components/toast-layer.test.ts` passes. By hand on Android: share one photo to WhatsApp; share three; cancel mid-fetch on a video. Note the iPhone result in the session note. Commit `feat(gallery): share photos and videos straight to other apps`.

---

## Part 2 — Heavy uploads

(There is no Task 4; numbering continues at 5.)

### Task 5: size and part rules

**Files:**
- Modify: `src/lib/storage/upload-rules.ts`, `src/lib/storage/upload-rules.test.ts`, `src/lib/storage/r2.ts` (re-export), `src/features/job-detail/ProductionReadySection.tsx` (uses `MAX_VIDEO_BYTES`)

**Interfaces:**
- Produces: `MAX_UPLOAD_BYTES = 5 * 1024 ** 3`; `MULTIPART_THRESHOLD_BYTES = 50 * 1024 ** 2`; `PART_BYTES = 10 * 1024 ** 2`; `planParts(bytes: number): { multipart: boolean; partCount: number }`; `checkUpload(kind, contentType, bytes?)` now refuses any type over `MAX_UPLOAD_BYTES`. `MAX_VIDEO_BYTES` is deleted.

- [ ] **Step 1: Failing tests** added to `upload-rules.test.ts`:
  - `checkUpload('completion','video/mp4', 100*1024**2 + 1).ok === true` (the old limit is gone)
  - `checkUpload('attachment','application/postscript', MAX_UPLOAD_BYTES).ok === true`; `+ 1` → `{ ok:false, reason:'size', limitBytes: MAX_UPLOAD_BYTES }`
  - `planParts(0)` and `planParts(MULTIPART_THRESHOLD_BYTES)` → `multipart: false`; `planParts(MULTIPART_THRESHOLD_BYTES + 1)` → `{ multipart: true, partCount: 6 }`; `planParts(MAX_UPLOAD_BYTES).partCount === 512`
  - Update the existing 100 MB assertions that this replaces.
- [ ] **Step 2:** Run → fails. Implement; replace the comment on the old constant with one line saying the limit moved to 5 GB with chunked upload (Nic, 2026-12-03). Fix `ProductionReadySection`'s size message to use `MAX_UPLOAD_BYTES` (show GB when ≥ 1 GB).
- [ ] **Step 3:** Tests pass, type-check clean. Commit `feat(files): upload limit is 5 GB for every file type`.

### Task 6: multipart on the server

**Files:**
- Create: `src/lib/storage/upload-target.ts`, `src/lib/storage/upload-target.test.ts`, `src/app/api/r2/multipart/route.ts`
- Modify: `src/lib/storage/r2.ts`, `src/lib/storage/upload-rules.ts` (one constant)

**Interfaces:**
- Produces in `upload-rules.ts`: `MAX_PARTS = 512` (`MAX_UPLOAD_BYTES / PART_BYTES`).
- Produces in `r2.ts`: `createMultipart(key, contentType): Promise<string /* uploadId */>`, `signPart(key, uploadId, partNumber): Promise<string>` (link valid 1 hour), `completeMultipart(key, uploadId): Promise<{ bytes: number }>`, `abortMultipart(key, uploadId): Promise<void>`.
  - `completeMultipart` calls ListParts server-side (paging if truncated) for the ETags, so the browser never reads an ETag and the bucket's CORS needs no change. It adds up the listed part sizes; over `MAX_UPLOAD_BYTES` it aborts the upload and throws a size error instead of completing. This is the only place the 5 GB limit is truly enforced — the size the browser declares at `create` is not trusted.
- Produces in `upload-target.ts` (pure): `keyInJobFolder(key: string, folder: string): boolean` — true only when `key` starts with `jobs/${folder}/`, `folder` is non-empty, and no segment of `key` is empty, `.` or `..`.
- Route `POST /api/r2/multipart`. Every action carries `target: { jobId: string; kind?: FileKind } | { newJob: true }`:
  - `create` `{ target, filename, contentType, bytes }` → `{ key, uploadId, partCount }`. Runs exactly the checks `/api/r2/upload-url` and `/api/jobs/new-attachment/upload-url` run today (signed in, valid kind, `checkUpload` with `bytes`, job visible on the session client), then `generateKey` / the holding-area key.
  - `sign` `{ target, key, uploadId, partNumber }` → `{ url }`. `partNumber` must be an integer 1..`MAX_PARTS`.
  - `complete` `{ target, key, uploadId }` → `{ ok: true }`; a size error from `completeMultipart` → 413 with the limit in the message.
  - `abort` `{ target, key, uploadId }` → `{ ok: true }`.
  - `sign`, `complete` and `abort` re-authorise on every call. Job target: read `id, r2_folder` for `jobId` on the caller's SESSION client (RLS hides jobs they may not see) → 404 if none → `keyInJobFolder(key, job.r2_folder ?? job.id)` or 403. New-job target: `ownsNewJobScratchKey` (existing, `src/lib/storage/new-job-attachments.ts`) with the caller's own user id, or 403. Never look a job up by folder name: `r2_folder` is free text and `id` is a uuid column, so a combined filter errors on every normal folder.

- [ ] **Step 1: Failing test** for `keyInJobFolder`: `('jobs/2026-12-02_sushiro_ab12cd34/completion/x.jpg', '2026-12-02_sushiro_ab12cd34')` → true; the same key against another job's folder → false; a folder that is a prefix of the real one (`'2026-12-02_sushiro'`) → false; `'jobs/f/../g/x.jpg'`, `'jobs/f//x.jpg'`, `'asst-chat/u/a.png'`, `''` with folder `'f'` → false; empty folder → false.
- [ ] **Step 2:** Run → fails. Implement. Run → passes.
- [ ] **Step 3:** Add `MAX_PARTS` and the four `r2.ts` functions, each logging usage like its neighbours.
- [ ] **Step 4:** Write the route. Every branch returns a JSON `error` with a real status on refusal.
- [ ] **Step 5:** Check against a preview with curl (bypass header from `.env.local`, never printed): create → sign two parts → PUT them → complete → the object exists at full size; `sign` with a key in another job's folder → 403; `sign` with `partNumber: 513` → 400; signed out → 401. Confirm in Cloudflare's docs whether unfinished multipart uploads are cleared by default; if not, add "add a lifecycle rule" to Nic's checklist. Commit `feat(files): chunked upload route`.

### Task 7: one client uploader, wired into every job-file upload

**Files:**
- Create: `src/lib/utils/run-pool.ts`, `src/lib/utils/run-pool.test.ts`, `src/features/job-detail/upload-to-r2.ts`
- Modify: `src/features/job-detail/upload-job-file.ts`, `AttachmentBuckets.tsx` (~138–170), `DesignBriefSection.tsx` (~80–92), `NewJobAttachments.tsx` (~63–85), `en.ts`, `zh.ts`

**Interfaces:**
- Produces: `runPool<T>(jobs: Array<() => Promise<T>>, opts: { concurrency: number; retries: number; signal?: AbortSignal }): Promise<T[]>` — results in input order; a job is retried up to `retries` extra times; once one job is out of retries the pool starts no more jobs and rejects with that error.
- Produces: `uploadToR2(opts: { target: { jobId: string; kind: FileKind } | { newJob: true }; file: Blob; filename: string; contentType: string; onProgress?: (fraction: number) => void; signal?: AbortSignal }): Promise<{ key: string }>`
  - `planParts(file.size).multipart === false` → today's single signed PUT through the existing url route for that target, then `onProgress(1)`.
  - Otherwise → `create`, then `runPool` over the parts with `concurrency: 3, retries: 3`. Each part job asks `sign` for its own link and then PUTs `file.slice` — so a retry always gets a fresh link and a slow or sleeping upload cannot die on an expired one; `onProgress(done / partCount)`, then `complete`. Any failure → `abort` (best effort) and rethrow with the reason.
  - For a multipart upload, holds a screen wake lock for its duration (`navigator.wakeLock?.request('screen')`, released in `finally`, re-requested on `visibilitychange` when the page is visible again; a refusal or missing API is ignored) — a locked phone screen freezes the page and stalls the upload.
  - Holds unsaved work for the whole upload (`holdUnsavedWork` from `src/features/app-version/unsaved-work.ts`).
  - Never writes a `files` row; callers do that after it resolves, as today.

- [ ] **Step 1: Failing test** for `runPool`: order preserved with concurrency 3; never more than 3 running at once; a job failing twice then succeeding resolves with `retries: 3`; a job failing 4 times rejects and later jobs never start; an aborted signal rejects.
- [ ] **Step 2:** Run → fails. Implement. Run → passes.
- [ ] **Step 3:** Implement `uploadToR2`.
- [ ] **Step 4:** `uploadJobFile` gains optional `onProgress` and replaces its url + PUT steps with `uploadToR2`. `AttachmentBuckets`, `DesignBriefSection` and `NewJobAttachments` replace their own url + PUT with `uploadToR2`, keeping their existing row insert and their existing error wording for the single-PUT cases. Each checks `checkUpload(kind, type, file.size)` before starting and toasts the size limit.
- [ ] **Step 5:** Progress: while a file is over the threshold, the uploading row or button shows `t(lang,'uploadingPercent')` (`'Uploading {n}%'`) beside its spinner. Under the threshold the existing spinner is unchanged.
- [ ] **Step 6:** By hand on the dev preview: a 300 MB video into Completion Photos and a 1 GB file into an attachment bucket both land and download byte-identical (compare size); switch wifi off for ten seconds mid-upload → it resumes; on a phone, the screen stays on while a big file uploads; cancel by closing the tab → no row appears in the job. Commit `feat(files): heavy files upload in retried pieces with progress`.

---

## Part 3 — Admin → Storage

### Task 8: storage rules

**Files:**
- Create: `src/lib/utils/storage-rules.ts`, `src/lib/utils/storage-rules.test.ts`

**Interfaces:**
- Produces:
  - `HEAVY_BYTES = 50 * 1024 ** 2`
  - `type StorageType = 'video' | 'photo' | 'document' | 'other'`; `storageTypeOf(nameOrKey: string): StorageType` by file ending, case-insensitive — video: mp4 mov m4v webm avi mkv 3gp; photo: jpg jpeg png heic heif webp gif; document: pdf ai psd eps svg tif tiff doc docx xls xlsx ppt pptx zip rar 7z dwg dxf cdr indd; else other.
  - `summarise(objects: { key: string; size: number }[]): { totalBytes: number; byType: Record<StorageType, number> }`
  - `KEEP_OPTIONS = ['1y','2y','3y','5y','7y','10y','never'] as const`; `type KeepKey`; `DEFAULT_KEEP: KeepKey = '5y'`
  - `isPastKeep(job: { status: string; completed_at: string | null }, keep: KeepKey, nowISO: string): boolean`
  - `adminMayDelete(f: { fileKind: string; jobStatus: string | null; otherCompletionFiles: number }): boolean` — false only for the last `completion` file of a `completed` job.
  - `formatBytes(n: number): string` — `'640 MB'`, `'1.2 GB'`.

- [ ] **Step 1: Failing tests:**
  - `storageTypeOf('IMG_4108.JPEG') === 'photo'`, `'walk.MOV'` → video, `'artwork-final.ai'` → document, a name with no ending → other.
  - `summarise` adds up by type and in total.
  - `isPastKeep({status:'completed', completed_at:'2021-12-02T00:00:00Z'}, '5y', '2026-12-03T00:00:00Z') === true`; one day inside 5 years → false; `completed_at: null` → false; `status:'scheduled'` with an old date → false; any job with `'never'` → false.
  - `adminMayDelete({fileKind:'completion', jobStatus:'completed', otherCompletionFiles:0}) === false`; with `1` other → true; `jobStatus:'scheduled'` → true; `fileKind:'attachment'` → true.
- [ ] **Step 2:** Run → fails. Implement. Run → passes. Commit `feat(admin): storage rules`.

### Task 9: storage data, admin routes, nightly clean-up

**Files:**
- Create: `src/lib/supabase/queries/storage.ts`, `src/lib/auth/guard-admin.ts`, `src/app/api/admin/storage/route.ts`, `src/app/api/admin/storage/delete/route.ts`, `src/app/api/cron/job-files-cleanup/route.ts`
- Modify: `src/lib/storage/r2.ts`, `src/app/api/admin/settings/route.ts` (import the moved guard), `src/app/api/admin/health/route.ts` (~line 98), `vercel.json`

**Interfaces:**
- Consumes: Task 8's rules.
- Produces:
  - `guardAdmin(): Promise<string | null>` moved unchanged from `admin/settings/route.ts`.
  - `r2.ts`: `listObjects(prefix?: string): Promise<{ key: string; size: number }[]>` (pages through `ListObjectsV2`; reuse an existing listing helper if the scratch-cleanup crons already have one). Comment: `shortcut: lists the whole bucket per page open, cache the totals if this gets slow`.
  - `storage.ts`: `getKeep(svc): Promise<KeepKey>` / `setKeep(svc, keep, adminId)` on `app_settings` key `job_files_keep` (missing row → `DEFAULT_KEEP`; same shape as `getRetention`/`setRetention` in `queries/job-bin.ts`); `jobsPastKeep(svc, keep, nowISO): Promise<{ id: string; r2_folder: string | null; fileCount: number }[]>`; `cleanJobFiles(svc, job): Promise<{ deleted: number; failed: number }>` — lists `jobs/{r2_folder ?? id}/`, deletes each object, then deletes the job's `files` rows whose object went; leaves the job, its messages and everything else.
  - `GET /api/admin/storage` → `{ totalBytes, byType, heavy: { fileId, name, bytes, jobId, jobTitle, uploadedAt, deletable }[], keep, options, due: { jobs, files } }`. Heavy = objects over `HEAVY_BYTES` that match a `files` row with a `job_id`, biggest first. Fetch rows ONLY for the heavy keys (`.in('r2_key', heavyKeys)`, in chunks of 200): Supabase returns at most 1,000 rows per select and `files` already holds 1,154, so reading the whole table silently drops files. Any count (`fileCount`, `due.files`) uses `{ count: 'exact', head: true }`, never the length of a fetched list. `due` uses `jobsPastKeep` at the next run time.
  - `PUT /api/admin/storage` `{ keep }` → validates against `KEEP_OPTIONS`.
  - `POST /api/admin/storage/delete` `{ fileIds: string[] }` (max 200) → `{ results: { fileId, ok, reason? }[] }`. Per file: `adminMayDelete`, delete the object, delete the row, insert an `events` row `kind: 'storage_file_deleted'` with actor, file name, bytes and job id.
  - Cron `GET /api/cron/job-files-cleanup`: `CRON_SECRET` check as in `bin-empty`; for each `jobsPastKeep` job run `cleanJobFiles`; insert an `events` row `kind: 'job_files_cleanup_cron'` with `{ keep, jobs, filesDeleted, filesFailed }`. `vercel.json`: `"30 20 * * *"` (04:30 SGT, after the bin). Health route: `checkLastCron('Old job files cron', 'job_files_cleanup_cron', 26, 'runs daily, 4:30am SGT')`.

- [ ] **Step 1:** Move `guardAdmin`; settings route still type-checks.
- [ ] **Step 2:** Implement `listObjects`, `storage.ts`, the three routes and the cron.
- [ ] **Step 3:** On the dev preview: GET as admin returns totals that roughly match the Cloudflare dashboard's bucket size; GET as a non-admin → 403; the cron without the secret → 403; the cron with it reports `jobs: 0` (nothing is five years old). Then prove the clean-up on a throwaway: a TEST completed job with one file, its `completed_at` set six years back via `db query --linked`; first confirm GET shows `due: { jobs: 1 }` and that the one job is the TEST job, then run the cron → its file and object are gone and the job remains; delete the TEST job. NEVER lower the real keep-for setting to test: previews share the live database and bucket, so a run with a short setting deletes real jobs' files.
- [ ] **Step 4:** Commit `feat(admin): storage usage, heavy-file delete and old-job clean-up`.

### Task 10: the Storage tab

**Files:**
- Create: `src/features/admin/StorageTab.tsx`
- Modify: `src/features/admin/AdminShell.tsx` (`Tab` type, `TABS`, render)

**Interfaces:**
- Consumes: Task 9's routes; `formatBytes`, `KEEP_OPTIONS` from Task 8.

- [ ] **Step 1:** Add `{ id: 'storage', label: 'Storage' }` before Settings, and render `StorageTab`. Follow `SettingsTab` for data loading, wording style and the save control.
- [ ] **Step 2:** Layout, top to bottom (phone-style storage display):
  - Total used, large. One horizontal bar split into four segments sized by `byType` (video `--blue`, photo `--terracotta`, document `--amber`, other `--line`), with a legend row giving each type's size.
  - **Heavy files (over 50 MB):** rows with a tick box, name (`truncate` inside a `min-w-0` flex item), size, job title, upload date (English). **Select all** and **Delete (n · size)**. A row with `deletable: false` has no tick box and a muted note "last completion photo". **PC only (Nic, 2026-12-04):** tick boxes, Select all and Delete are `hidden md:flex` / `hidden md:block`; below `md` show one muted line "View only on a phone. Deleting is done on a PC." (i18n en + zh) instead. The keep-for control is also `hidden md:block`; below `md` show its current value as text with "change it on a PC". Phone = view only.
  - Delete opens the shared `Modal` (z above 60): "Delete n files (size)? This cannot be undone." On confirm, POST, then keep any failed rows ticked with their reason and toast a summary through `batchSummary` (`src/lib/utils/batch-summary.ts`).
  - **Keep completed jobs' files for:** a select of `KEEP_OPTIONS` labelled `1 year … 10 years, Never`, saved on change like the bin setting; under it "Next clean-up would remove: n files from m jobs", refreshed after a save.
- [ ] **Step 3:** By hand at 360 px wide and on desktop: no sideways scroll, the bar and list read correctly, delete of a TEST heavy file works and the total drops. `toast-layer` test passes. Commit `feat(admin): Storage tab`.

---

## Finish

- [ ] `npm run type-check`, `npm run build`, and every `*.test.ts` under `src` green.
- [ ] Nic's checklist gains: test Download and Share on his phone and an iPhone; upload one real artwork file; glance at Admin → Storage; "Old job files cron" line in Health the next morning.
- [ ] Changelog entry only once something reaches `main` (CLAUDE.md session end, step 4).
