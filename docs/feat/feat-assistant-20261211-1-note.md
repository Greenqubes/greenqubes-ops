# Muse connector: an outside assistant signs in as one person and uses the assistant's tools

**Date:** 2026-12-11
**Status:** LIVE on production 2026-12-11 19:59 SGT (`8e0b800`). No What's new entry (nothing changed for the team).
**Migration:** none.

## What Nic asked for

Whether Meta Muse, his phone assistant, could be connected to the webapp. Then: build it for himself only ("for me now is ok"), with create draft job included ("wont hurt").

## What was built

**The door** (`src/app/api/mcp/route.ts`). A stateless MCP server answering `POST` with plain JSON: `initialize`, `ping`, `tools/list`, `tools/call`. The wire rules are hand-written in the pure `src/lib/mcp/protocol.ts`; no dependency was added. It offers the seven tools in `TOOL_DEFINITIONS` (six look-ups plus `create_pending_job` with its file-filing option removed, since chat attachments only exist in the in-app assistant). `web_search` is not offered. Tool calls go through the existing `executeTool`.

**Sign-in** is Supabase's OAuth 2.1 server (beta). A signed-out call gets 401 with a `WWW-Authenticate` header pointing at `/.well-known/oauth-protected-resource`, which names Supabase Auth as the place to sign in. `/.well-known/oauth-authorization-server` passes Supabase's own answer through for assistants that look on the app's address. `/.well-known/` is skipped by the middleware.

**Approval page** (`src/app/oauth/consent/page.tsx`, buttons post to `src/app/api/oauth/decision/route.ts`). Shows which assistant is asking and where it returns to, with Allow and Cancel.

**Running as the person.** `runAsToken` in `src/lib/supabase/server.ts` uses AsyncLocalStorage: inside it, `createClient()` returns a client acting as the bearer token's user, so every assistant query runs under RLS unchanged. Outside it, `createClient()` behaves exactly as before. The door uses the person's real role, never preview-as.

**The lock.** `emailAllowed` checks the Vercel production setting `MCP_ALLOWED_EMAILS` (comma list; unset means nobody) at the door, on the approval page and at the Allow button.

## Setup Nic did by hand

- Supabase → Authentication → OAuth Server: on, path `/oauth/consent`.
- Supabase → URL Configuration: Site URL changed from `localhost:3000` to the production URL. The approval page opens at Site URL + path, so it showed a localhost error until this changed.
- Supabase → OAuth Apps: "Muse" added by hand, redirect `https://agent.meta.ai/api/hatch/oauth/callback`. Muse asked for a client ID instead of registering itself.
- Allow Dynamic OAuth Apps: off. Muse needed one re-login after it was switched off.
- Vercel: `MCP_ALLOWED_EMAILS` added for production, then a redeploy.
- Muse: custom connector pointing at `https://greenqubes-ops.vercel.app/api/mcp`.

## Checks

- `src/lib/mcp/protocol.test.ts` (new) and `middleware-scope.test.ts` (two new cases) pass. Type check and a local production build were clean.
- Dev preview confirmed on the commit by `/api/version`; signed-out and bad-token calls answered 401; the pointer answered correctly.
- Production confirmed on `8e0b800` by `/api/version`; release time decoded from the deployment's `x-vercel-id`. Login 200, schedule 307, door 401.
- Nic's tests on the live app, all passed by his report: look-ups match the app, prices refused, a TEST draft created, normal Google login unaffected, Muse works with self-registration off.
- Not seen by Claude: a signed-in call, the approval page, or any Muse answer.

## Commits

- `8e0b800`: the connector (10 files).
- `8cd37b9`: session-end documents.

## Left open

- The OAuth token is a normal Supabase token for that person (plus a `client_id` claim). The seven-tool limit is the door's, not the token's. A RESTRICTIVE policy on `(auth.jwt() ->> 'client_id') is null` would close a table, such as `job_financials`, to outside assistants; it needs a migration and Nic's call.
- The approval page is English only and not in the i18n files, since only allow-listed people see it.
- A signed-out visitor to the approval page is sent to `/login` and loses the request; they sign in and connect again.
- Tool calls from the door are not written to `api_usage_logs`.
- Whether Muse stays connected over days without a re-login is not yet known.
- Opening the connector to other people is a decision for Nic: client data an assistant looks up goes to that assistant's cloud.
- Session start: the older history in `docs/plan.md` and the checklist's past Done sections were not read in full. AI importance question skipped (Nic's call).
