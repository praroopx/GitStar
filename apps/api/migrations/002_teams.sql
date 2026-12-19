create table members (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id text not null references "user"(id) on delete cascade,
  role text not null check (role in ('owner', 'member', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index on members (user_id);

insert into members (workspace_id, user_id, role, created_at) select id, owner_id, 'owner', created_at from workspaces;
alter table workspaces drop column owner_id;

create table invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  role text not null check (role in ('member', 'viewer')),
  token_hash text not null unique, -- the link itself is never stored
  created_by text not null references "user"(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days'
);
create index on invites (workspace_id);

-- The app's login can skip row-level security, so work inside a CRM switches to this limited role.
do $$ begin
  create role crm_app nologin;
exception when duplicate_object or unique_violation then null; -- roles are shared by all databases on a server
end $$;
grant crm_app to current_user;
grant usage on schema public to crm_app;

create function current_workspace() returns uuid language sql stable
  return nullif(current_setting('app.workspace_id', true), '')::uuid;

grant select on workspaces to crm_app;
grant select on blueprints to crm_app;
grant select, insert, update, delete on records to crm_app;
grant select, update (role), delete on members to crm_app;
grant select, insert, delete on invites to crm_app;
grant select (id, name, email) on "user" to crm_app;

alter table workspaces enable row level security;
alter table blueprints enable row level security;
alter table records enable row level security;
alter table members enable row level security;
alter table invites enable row level security;
alter table "user" enable row level security;

create policy this_workspace on workspaces to crm_app using (id = current_workspace());
create policy this_workspace on blueprints to crm_app using (workspace_id = current_workspace());
create policy this_workspace on records to crm_app using (workspace_id = current_workspace());
create policy this_workspace on members to crm_app using (workspace_id = current_workspace());
create policy this_workspace on invites to crm_app using (workspace_id = current_workspace());
-- members is filtered by its own policy, so this means "people in this CRM"
create policy teammates on "user" to crm_app using (exists (select 1 from members where members.user_id = "user".id));
