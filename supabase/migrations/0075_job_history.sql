-- 0075_job_history.sql
--
-- A change history on every job (Nic, 2026-11-13; built 2026-12-11): who
-- changed what, and when, shown in small grey text at the bottom of the job
-- page to every role that can open the job.
--
-- HOW: triggers, so every way a job changes is recorded without any route
-- having to remember to: the job form, stage buttons, schedule drags, To
-- arrange, the assistant. One row per changed field, old -> new.
--
-- WHO: get_my_id() for a signed-in write. A server route writing with the
-- service key names the person in the x-gq-actor header
-- (createServiceClient(actorId)); the header is trusted ONLY from
-- service_role, so a signed-in user cannot write under someone else's name.
-- No actor (crons, AI scoring) shows as "System".
--
-- Money lives in job_financials, which has no trigger here: a price can never
-- reach the history.

create table public.job_history (
  id         uuid        primary key default gen_random_uuid(),
  job_id     uuid        not null references public.jobs(id) on delete cascade,
  -- No FK on purpose (like jobs.created_by): a Bin restore must not fail on
  -- someone whose account has gone. actor_name is the name at the time.
  actor_id   uuid,
  actor_name text,
  at         timestamptz not null default now(),
  field      text        not null,
  old_value  text,
  new_value  text
);
create index job_history_job_at_idx on public.job_history (job_id, at desc);

grant select, insert, update, delete on public.job_history to authenticated;
grant select, insert, update, delete on public.job_history to service_role;

alter table public.job_history enable row level security;

-- Read-only for people: no insert/update/delete policy exists, the triggers
-- write as the table owner. Visible exactly when the job is (the subquery
-- runs under the caller's own jobs policies). Installers never see who was
-- merely suggested.
create policy "job_history: follows the job"
  on public.job_history for select to authenticated
  using (
    exists (select 1 from public.jobs j where j.id = job_id)
    and (field not like '%\_suggested' or coalesce(get_my_role(), '') <> 'installer')
  );

-- The 0062 rule for every job-linked table.
create policy "pending private" on public.job_history as restrictive for all to authenticated
  using (not job_hidden_from_me(job_id))
  with check (not job_hidden_from_me(job_id));

-- ── who is making this change ────────────────────────────────────────────────
create or replace function job_history_actor() returns uuid
language plpgsql stable security definer
set search_path = public
as $$
declare h text;
begin
  if get_my_id() is not null then return get_my_id(); end if;
  if coalesce(auth.role(), '') = 'service_role' then
    h := current_setting('request.headers', true)::json->>'x-gq-actor';
    return (select id from users where id::text = h);
  end if;
  return null;
exception when others then
  return null;
end $$;

create or replace function job_history_add(p_job uuid, p_field text, p_old text, p_new text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare a uuid := job_history_actor();
begin
  insert into job_history (job_id, actor_id, actor_name, field, old_value, new_value)
  values (p_job, a, (select name from users where id = a), p_field, left(p_old, 300), left(p_new, 300));
end $$;

-- Otherwise anyone signed in could call these through the API and forge a line.
revoke all on function job_history_actor()                    from public, anon, authenticated;
revoke all on function job_history_add(uuid, text, text, text) from public, anon, authenticated;

-- ── the job's own fields ─────────────────────────────────────────────────────
create or replace function log_job_changes() returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  f text; ov text; nv text;
begin
  foreach f in array array[
    'status', 'project_title', 'date', 'date_end', 'time_start', 'time_end',
    'client', 'client_poc_name', 'client_poc_phone', 'location', 'description',
    'punctuality', 'sales_poc_id', 'production_ready', 'do_issued',
    'production_instructions', 'notes', 'design_brief', 'design_due_date',
    'design_completed_at', 'no_designer', 'arrange_state'
  ] loop
    ov := o->>f; nv := n->>f;
    if ov is distinct from nv then
      if f = 'sales_poc_id' then
        ov := (select name from users where id::text = ov);
        nv := (select name from users where id::text = nv);
      end if;
      perform job_history_add(new.id, f, ov, nv);
    end if;
  end loop;
  return null;
exception when others then
  return null;  -- the history must never be the reason a save fails
end $$;

create trigger jobs_log_changes
  after update on public.jobs
  for each row execute function log_job_changes();

-- ── crew: drivers, support crew, designers, coordinators, contractors ───────
create or replace function job_crew_kind(p_table text, r jsonb) returns text
language sql immutable
as $$
  select case p_table
           when 'job_designers'         then 'designer'
           when 'job_coordinators'      then 'coordinator'
           when 'job_external_contacts' then 'contractor'
           else case when (r->>'is_sub_installer')::boolean then 'support' else 'driver' end
         end
      || case when (r->>'is_suggestion')::boolean then '_suggested' else '' end;
$$;

create or replace function job_crew_name(r jsonb) returns text
language sql stable security definer
set search_path = public
as $$
  select coalesce(
    (select name from external_contacts where id::text = r->>'contact_id'),
    (select name from users             where id::text = r->>'user_id'),
    'Someone');
$$;

create or replace function log_job_crew() returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_job  uuid := coalesce(n->>'job_id', o->>'job_id')::uuid;
  o_kind text; n_kind text; o_who text; n_who text;
  v_hit  int;
begin
  -- A Bin restore re-inserts the crew; that is not someone adding them.
  if current_setting('gq.history_off', true) = '1' then return null; end if;
  -- The job itself is being deleted and this row is cascading away with it.
  if not exists (select 1 from jobs where id = v_job) then return null; end if;

  if o is not null then o_kind := job_crew_kind(tg_table_name, o); o_who := job_crew_name(o); end if;
  if n is not null then n_kind := job_crew_kind(tg_table_name, n); n_who := job_crew_name(n); end if;
  if o_kind = n_kind and o_who = n_who then return null; end if;

  if o is not null then perform job_history_add(v_job, o_kind, o_who, null); end if;
  if n is not null then
    -- Crew saves delete every row and re-insert the ones kept. Someone taken
    -- off and put straight back by the same save did not change: drop the
    -- "removed" line instead of adding an "added" one.
    delete from job_history
     where job_id = v_job and field = n_kind and old_value = n_who and new_value is null
       and at > now() - interval '15 seconds'
       and actor_id is not distinct from job_history_actor();
    get diagnostics v_hit = row_count;
    if v_hit = 0 then perform job_history_add(v_job, n_kind, null, n_who); end if;
  end if;
  return null;
exception when others then
  return null;  -- the history must never be the reason a save fails
end $$;

create trigger job_assignees_log_crew
  after insert or update or delete on public.job_assignees
  for each row execute function log_job_crew();
create trigger job_designers_log_crew
  after insert or update or delete on public.job_designers
  for each row execute function log_job_crew();
create trigger job_coordinators_log_crew
  after insert or update or delete on public.job_coordinators
  for each row execute function log_job_crew();
create trigger job_external_contacts_log_crew
  after insert or update or delete on public.job_external_contacts
  for each row execute function log_job_crew();

-- ── Bin restore keeps the history ────────────────────────────────────────────
-- 0063's function, with job_history added to the list (mirror:
-- BIN_CHILD_TABLES in src/lib/utils/bin-snapshot.ts), the crew triggers
-- silenced while it re-inserts, and one "restored" line written at the end.
create or replace function restore_job_snapshot(p_bin_id uuid, p_snapshot jsonb)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  v_job   jsonb := p_snapshot->'job';
  v_id    uuid  := (v_job->>'id')::uuid;
  t       text;
begin
  if not exists (select 1 from job_bin where id = p_bin_id) then
    raise exception 'bin entry % no longer exists', p_bin_id;
  end if;
  if exists (select 1 from jobs where id = v_id) then
    raise exception 'job % already exists', v_id;
  end if;

  perform set_config('gq.history_off', '1', true);

  perform bin_insert_rows('jobs', jsonb_build_array(v_job));

  -- Three BEFORE INSERT triggers rewrote columns the job must keep:
  -- stamp_scheduled_at (now() → the job would lose its FCFS place),
  -- stamp_r2_folder, stamp_jobs_created_by. Put the snapshot's values back.
  -- (scheduled_at's trigger is UPDATE OF status only, so this does not refire.)
  update jobs set
    scheduled_at = (v_job->>'scheduled_at')::timestamptz,
    r2_folder    = v_job->>'r2_folder',
    created_by   = (v_job->>'created_by')::uuid,
    created_at   = (v_job->>'created_at')::timestamptz
  where id = v_id;

  foreach t in array array[
    'job_financials', 'job_assignees', 'job_coordinators', 'job_designers',
    'job_external_contacts', 'attachment_buckets', 'files', 'messages',
    'job_tasks', 'design_scores', 'job_chat_state', 'job_history'
  ] loop
    perform bin_insert_rows(t, p_snapshot->'children'->t);
  end loop;

  perform job_history_add(v_id, 'restored', null, null);

  delete from job_bin where id = p_bin_id;
  return v_id;
end $$;

revoke all on function restore_job_snapshot(uuid, jsonb) from public, anon, authenticated;
