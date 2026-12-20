-- One row for every change of a record. Sent to Kafka afterwards, see events.ts.
-- The old and new values are left out on purpose: nothing needs them yet, and a deleted lead should not live on here.
create table events (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  object_id uuid not null,
  record_id uuid not null, -- no reference, because an event outlives its record
  user_id text references "user"(id) on delete set null, -- empty for a visitor of a website
  kind text not null check (kind in ('insert', 'update', 'delete')),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index on events (id) where sent_at is null;
create index on events (workspace_id);
-- Nobody gets a grant: only the trigger writes here, and only the worker reads.
alter table events enable row level security;

-- A trigger, so no change can be forgotten, whoever makes it. It runs with the rights of its owner,
-- because visitors and people inside a CRM may not touch events themselves.
create function note_change() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  changed records := case when tg_op = 'DELETE' then old else new end;
begin
  -- When a whole CRM is deleted, its records go too, and then there is nothing to note them in.
  insert into events (workspace_id, object_id, record_id, user_id, kind)
  select id, changed.object_id, changed.id, nullif(current_setting('app.user_id', true), ''), lower(tg_op)
  from workspaces where id = changed.workspace_id;
  return null;
end $$;

create trigger note_change after insert or update or delete on records for each row execute function note_change();
