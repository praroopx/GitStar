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

-- One row for each demo, so that they can be counted, also after the guest is deleted.
create table demos (created_at timestamptz not null default now());

-- Guests share a daily limit. What they asked still counts after they are deleted, so the row stays, without a name.
alter table ai_requests
  add column guest boolean not null default false,
  alter column user_id drop not null,
  drop constraint ai_requests_user_id_fkey,
  add constraint ai_requests_user_id_fkey foreign key (user_id) references "user"(id) on delete set null;
create index on ai_requests (created_at) where guest;
