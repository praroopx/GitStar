-- Rules such as "when a lead moves to Follow Up, email Asha". `trigger` and `action` are checked by automations.ts.
create table automations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  object_id uuid not null,
  trigger jsonb not null,
  action jsonb not null,
  enabled boolean not null default true,
  since timestamptz not null default now(), -- when it was switched on: nothing before this counts
  worked_at timestamptz not null default 'epoch', -- when the worker last did something for it, so that everyone gets a turn
  created_at timestamptz not null default now()
);
create index on automations (workspace_id);

-- Emails sent in the day that began at emailed_since. Here and not in the rules, so making a rule again doesn't start the count again.
alter table workspaces add column emailed int not null default 0, add column emailed_since timestamptz not null default now();

-- One thing to do for one lead, and how it went.
create table automation_runs (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  automation_id uuid not null references automations(id) on delete cascade,
  record_id uuid not null, -- no reference, because the lead can be deleted before its turn
  key text not null, -- the event, or the moment a silence began, so nothing is done twice
  status text not null default 'waiting' check (status in ('waiting', 'done', 'skipped', 'failed')),
  message text,
  tries int not null default 0,
  next_try timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (automation_id, record_id, key)
);
create index on automation_runs (automation_id, next_try) where status = 'waiting';
create index on automation_runs (workspace_id, id desc);

grant select, insert, update (enabled, since), delete on automations to crm_app;
grant select on automation_runs to crm_app;
alter table automations enable row level security;
alter table automation_runs enable row level security;
create policy this_workspace on automations to crm_app using (workspace_id = current_workspace());
create policy this_workspace on automation_runs to crm_app using (workspace_id = current_workspace());

-- An event now also says between which stages a lead moved.
alter table events add column stage_from uuid, add column stage_to uuid;
create or replace function note_change() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  changed records := case when tg_op = 'DELETE' then old else new end;
begin
  -- When a whole CRM is deleted, its records go too, and then there is nothing to note them in.
  insert into events (workspace_id, object_id, record_id, user_id, kind, stage_from, stage_to)
  select id, changed.object_id, changed.id, nullif(current_setting('app.user_id', true), ''), lower(tg_op),
    case when tg_op <> 'INSERT' then old.stage_id end, case when tg_op <> 'DELETE' then new.stage_id end
  from workspaces where id = changed.workspace_id;
  return null;
end $$;
