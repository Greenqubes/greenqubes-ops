-- The scheduler's note for the Google jobsheet (Nic, 2026-12-15): shown in red
-- brackets under the crew's names in Driver & Installer. Kept apart from
-- jobs.notes, which outside contractors can read on their link.
alter table public.jobs add column sheet_note text;

-- 0075's function with sheet_note added to the list; nothing else changed.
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
    'production_instructions', 'notes', 'sheet_note', 'design_brief', 'design_due_date',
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

-- Only the scheduler and admin may write it (Nic, 2026-12-15). Other roles may
-- update the rest of a job, so this column needs its own lock. Server routes
-- on the service key have no signed-in person and pass (Bin restore).
create or replace function guard_sheet_note() returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if get_my_id() is not null
     and coalesce(get_my_role(), '') not in ('scheduler', 'admin')
     and new.sheet_note is distinct from (case when tg_op = 'UPDATE' then old.sheet_note end) then
    raise exception 'only the scheduler or admin may change the jobsheet note' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger jobs_guard_sheet_note
  before insert or update of sheet_note on public.jobs
  for each row execute function guard_sheet_note();
