-- The picture of a CRM. Anyone who knows its id can load it, and it is kept for a year, so a new picture gets a new id.
create table logos (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references workspaces(id) on delete cascade,
  type text not null,
  data bytea not null
);
grant select, insert, update, delete on logos to crm_app;
alter table logos enable row level security;
create policy this_workspace on logos to crm_app using (workspace_id = current_workspace());

grant update (name) on workspaces to crm_app;

-- A CRM that someone keeps, to make new ones from. It belongs to a person and not to a CRM, so it is never read inside
-- a CRM: nobody gets a grant, and every question about it says whose it is.
create table templates (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user"(id) on delete cascade,
  name text not null,
  definition jsonb not null, -- a blueprint, without what was removed. No leads.
  site jsonb,
  created_at timestamptz not null default now()
);
create index on templates (user_id, created_at desc);
alter table templates enable row level security;
