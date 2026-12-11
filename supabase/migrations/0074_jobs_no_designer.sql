-- "None" on the job form's Designers row (Nic, 2026-12-04): a job cannot
-- leave Drafts until someone picked a designer or said it needs none, so
-- "none needed" has to be remembered apart from "nobody picked yet".
-- Existing jobs stay false; the rule only bites when a Draft moves on.
alter table public.jobs add column no_designer boolean not null default false;
