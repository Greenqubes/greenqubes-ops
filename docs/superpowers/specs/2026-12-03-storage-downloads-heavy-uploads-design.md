# Straight downloads, heavy uploads, and an Admin Storage page

Date: 2026-12-03. Asked for by Nic. Status: approved by Nic 2026-12-03 (with the Cancel button on the share overlay). Plan: `docs/superpowers/plans/2026-12-03-storage-downloads-heavy-uploads.md`. Nothing is built.

## Summary in plain words

1. **Download** starts straight away, with the exact name the file was uploaded under. No new tab. In the Gallery, **Share** sends a photo or video straight to another app from the phone.
2. **Heavy files** (client artwork, 4K videos) upload in pieces that retry by themselves. The limit goes from 100 MB (videos) to 5 GB per file.
3. **Admin → Storage** shows how much storage is used by videos, photos and documents, lists the heavy files so admin can delete them, and lets admin set how many years a completed job's files are kept (starts at 5).

## Why

- Nic wanted a WeTransfer-style way to pass heavy client artwork around the team. WeTransfer links die in 3 days; Google Drive is too small and is another outside service.
- R2 storage costs about US$0.015 per GB per month with free downloads, so files do not need to expire quickly. Heavy files can live in the job's own files, as long as admin can see and control the space.
- Installers film in 4K; files are too heavy to upload and videos are capped at 100 MB.
- Downloading a photo on a phone opens a new tab, and the saved copy gets a random name. Nic's example (job "dismantle sushiro chinatown selected sites"): the list says `IMG_4108.jpeg`, the saved file is a random code.

## Goals

- Download = one tap, file saved under the name shown in the app.
- A 2 GB file uploads reliably on an ordinary connection, with visible progress.
- Admin can see storage use, remove heavy files, and set a keep-for period.

## Non-goals

- No stand-alone "Send files" page and no share links (dropped by Nic once the storage cost was clear).
- No photo shrinking (considered, then dropped by Nic 2026-12-03: originals are kept at full quality, and sharing lets the receiving app compress).
- No video compression. A phone browser cannot do it reliably, and a video service would be a new vendor (stack is locked).
- No renaming of uploads. Nic: "download back the exact name as the file name was uploaded". A file the phone named with a random code keeps that name.
- No change to who may upload, see or delete job files in the job form.
- Assistant chat files, assistant project files and bug screenshots keep their current upload path and limits.

## Anti-goals

- An uploaded file must never be altered: what comes back is byte-for-byte what went up.
- The keep-for clean-up must never delete files of a job that is not completed, and must never delete the job itself.
- A failed or half-finished upload must never appear in a job's file list.

## Approaches considered

| | What | Trade-off | Verdict |
|---|---|---|---|
| A | Stand-alone Send files page, links expire after 90 days | New page, new table, share links | Dropped by Nic: no auto-delete needed at this cost |
| B | Heavy files in the job's own files, chunked upload, Admin Storage page for control | Chunked upload is the biggest piece | **Picked** |
| C | Same as B but one-piece uploads | Half the work; a dropped connection at 90% of 2 GB restarts from zero | Rejected: heavy files are the point |
| D | Google Drive links | No build | Rejected by Nic: too small, another outside component |

## Part 1 — Straight downloads (build first, small)

How it works today: every Download button calls `POST /api/r2/download-url` with `{ key, filename }`, gets a signed link whose content-disposition is `inline; filename*=…` (`contentDisposition` in `src/lib/storage/r2.ts`), then `window.open(url, '_blank')`. The browser shows the file in a new tab; saving from there uses the object's key, which is random.

Change:
- `download-url` accepts `download: true` and then signs with `attachment; filename*=…`. Without the flag it stays `inline`, because previews (image viewer, PDF viewer, voice notes, scan source) depend on it. The access checks in the route are untouched.
- One shared client helper (name is the builder's call) that asks for a download link and starts it through a hidden frame, so the page itself never navigates. (A link click or `location.assign` would trip the job form's unsaved-edits leave guard and show "Leave site?".) It must read the response and surface a failure as a toast, not swallow it.
- Every Download button uses it: `ProductionReadySection` (`DownloadButton`), `AttachmentBuckets`, `DesignBriefSection`, `ChatSection`, and the Gallery's single download. The Gallery's batch download (`saveFileToDevice`, blob-based, 2026-11-19) already saves with the right names and stays as it is.
- The name sent is `files.name` exactly. If a row has no name, fall back to the last part of the key, as today.

Check on a real Android phone and an iPhone: tap Download on a photo and a video; the file lands in Downloads under the listed name; no tab opens.

### Share button in the Gallery (added by Nic, 2026-12-03)

Nic: press Share on a gallery image and send it straight to another app (WhatsApp and so on) without downloading it first.

- A Share button in the Gallery viewer beside Download, and a Share action in Select mode beside the batch Download, for photos and videos.
- Uses the device's own share sheet (`navigator.share` with files). The app fetches the file through the same signed link the batch download uses (`saveFileToDevice`'s fetch-to-blob step — share that code), wraps it as a `File` with the name shown in the app, and hands it to the share sheet. Nothing is saved to the phone's Downloads.
- Shown only where the device can share files (`navigator.canShare({ files })`); hidden otherwise, which covers most PC browsers. No fallback.
- The share call must run from the tap. If fetching first loses the tap on iOS, fetch when the viewer opens the item or show a second "Share now" tap; builder to test on a real iPhone.
- Cap: 200 MB per share (the whole file is held in memory). The app does not know a file's size until it starts fetching it, so the check happens then: over the cap, the fetch stops and a message says to use Download instead.
- A cancelled share sheet is not an error and shows no toast.
- **Loading overlay (Nic):** while the file is being fetched, a dark grey overlay covers the whole app with a simple animated spinner (stroke-only SVG, no emoji) and the words "Preparing to share…" (i18n, en + zh). Taps on the app behind it do nothing. It sits above the bottom nav and every other overlay but below toasts (under z-[100]). It closes when the share sheet opens, on failure (with a toast giving the reason), or on Cancel.
- **Cancel button on the overlay (Claude's addition, to confirm with Nic):** aborts the fetch (AbortController) and closes the overlay, so a stalled fetch on a weak signal does not force a page refresh. A refresh also aborts it.

## Part 2 — Heavy uploads

### Chunked upload

- Applies to job files: `upload-job-file.ts` (photo sections, Signed DO, chat files), `AttachmentBuckets`, `DesignBriefSection`, `NewJobAttachments`. Bring the three that do their own PUT onto one shared uploader rather than adding chunking four times.
- Files at or under 50 MB keep today's single signed PUT. Above that, R2 multipart: create → signed part URLs → complete, with abort on cancel or failure. Part size about 10 MB, 3 parts in flight, each part retried a few times before the upload fails. Each part gets its link just before it is sent, so a slow upload cannot die on an expired link. On a phone the screen is kept awake while a chunked upload runs.
- New server routes sit beside `/api/r2/upload-url` and run the same checks it runs today (signed in, caller can see the job, `checkUpload`, the new-job holding-area ownership check). The `files` row is written only after complete succeeds, as now.
- The browser cannot read a part's ETag unless the bucket's CORS exposes it. Builder's choice: have the complete route call ListParts server-side (no bucket change), or add `ETag` to the bucket's exposed headers (a one-off dashboard step for Nic). Prefer the first.
- Unfinished multipart uploads: confirm R2 clears them by default (7 days); if not, add a lifecycle rule and say so in the checklist.
- Progress: a bar with percent on the row being uploaded. The upload claims unsaved work (`useUnsavedWork` / `holdUnsavedWork`) so the auto-refresh after a deploy cannot kill it.
- Limits (`upload-rules.ts`): 5 GB per file for every kind that accepts the type today; `MAX_VIDEO_BYTES` goes from 100 MB to 5 GB. Which kinds accept which types does not change. Checked before the transfer starts, and enforced on the server when the pieces are joined (their real sizes are added up; over 5 GB is refused and discarded).

## Part 3 — Admin → Storage

A new tab in `AdminShell`, real admin only (the real role, never preview-as; `getEffectiveRole` never answers `'admin'`).

```
Storage                                  38.2 GB used
[ Videos 21 GB | Photos 12 GB | Documents 5 GB | Other 0.2 GB ]

Heavy files (over 50 MB)            [Select all] [Delete]
[ ] site-walk.mp4      1.2 GB   Tangs fit-out · 3 Nov 2026
[ ] artwork-final.ai   640 MB   Fossil Westgate · 12 Oct 2026

Keep completed jobs' files for: [ 5 years v ]
Next clean-up would remove: 0 files from 0 jobs
```

- **Sizes** come from listing the R2 bucket (`ListObjectsV2`, already imported in `r2.ts`); the `files` table has no size column. Keys are matched to `files` rows for the name, job and date. Objects with no row (voice notes, assistant files, bin leftovers) count under their type but are not offered in the heavy list unless they belong to a job. Listing live on page open is acceptable at today's volume; if it gets slow, cache the totals — mark that as a shortcut in the code.
- **Types** by file ending: videos, photos, documents (PDF, AI, PSD, Office, ZIP), other.
- **Heavy** = over 50 MB, biggest first, with name, size, job title and upload date. Dates in English (hard rule).
- **Delete**: tick some or Select all, then a confirm pop-up stating the count and total size and that it cannot be undone. Deletes the R2 object and the `files` row, records an `events` row (who, when, which file, which job). Reads every response; anything that failed stays ticked with its reason. This is an admin override: it ignores the job form's per-section delete rules, except it still refuses the last completion photo of a completed job.
- **Phone is view only (Nic, 2026-12-04):** on a phone-width screen the tick boxes, Select all and Delete are hidden and a line says "View only on a phone. Deleting is done on a PC." The keep-for setting shows as plain text ("5 years · change it on a PC"), not a control. The usage bar, the heavy list and the "next clean-up" line still show. This is a guard against deleting on the go, done by screen width (Tailwind `md`); it is not a location or device check.
- **Keep-for setting**: 1, 2, 3, 5, 7, 10 years or Never, default 5 years, stored in `app_settings` beside `bin_retention` (same pattern as Admin → Settings). No migration expected; if one is needed, claim its number per CLAUDE.md first.
- **Nightly clean-up** (new cron, modelled on `bin-empty`, secret-checked, shown in Admin → Health): for each job with status `completed` and `completed_at` older than the setting, delete every file of that job — photos, videos, documents, attachments, chat files and voice notes — rows and R2 objects. The job, its details and its chat text stay. Jobs with no `completed_at` are skipped. Jobs in the Bin follow the Bin's own retention, not this. Logs how many jobs and files it removed.
- **"Next clean-up would remove"** uses the same rule as the cron (one shared pure function, tested), so admin sees the effect of a shorter setting before the night it takes effect.
- Overlay rules apply: the confirm pop-up sits above the bottom nav (`z-[60]`+) and below toasts (`z-[100]`).
- i18n: new strings in `en.ts` and `zh.ts`; `bn.ts` falls back to English.

## Constraints

- Stack is locked: R2 only, no new vendor, no new npm dependency expected (`@aws-sdk/client-s3` already has multipart).
- Dev branch first; a parallel session is active in the main folder, so build in a worktree.
- Any service-key route that takes a job id must check the caller can see the job first (pending-privacy rule).
- Check the response of everything that writes (the silent-write trap).

## Left to the builder

- Names and file layout of the shared uploader, the download helper and the new routes.
- Exact retry counts and concurrency.
- Whether the Storage tab pages the heavy list.

## Build order

1. Part 1 (own preview, can go live alone).
2. Part 2.
3. Part 3.

## Amended after review, 2026-12-03

Seven fixes from a review of the plan against the code, all folded in above and in the plan: download through a hidden frame; the chunked-upload access check goes by job id, not folder name; the heavy list looks up only heavy files (the files table is past the 1,000-row read limit); the clean-up is tested on a backdated TEST job, never by shortening the real setting; fresh link per piece; screen kept awake during big uploads; the 5 GB limit enforced on the server.

## Calls made by Claude, not yet confirmed by Nic

- Heavy = over 50 MB; chunking also starts at 50 MB.
- Share cap of 200 MB per file, and a Cancel button on the share loading overlay.
- Keep-for choices and that it counts from `completed_at`; chat files and voice notes are included, chat text is not.
- Admin delete on the Storage page overrides the job form's delete rules but keeps a completed job's last completion photo.
- The "next clean-up would remove" line.
