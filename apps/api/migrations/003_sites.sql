create table builds (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user"(id) on delete cascade,
  description text not null,
  status text not null default 'working' check (status in ('working', 'done', 'failed')),
  steps jsonb not null default '[]',
  result jsonb, -- { draft, site, leftOver }
  message text, -- why it failed
  created_at timestamptz not null default now()
);
create unique index one_build_at_a_time on builds (user_id) where status = 'working';
create index on builds (user_id, created_at desc);

create table sites (
  workspace_id uuid primary key references workspaces(id) on delete cascade,
  slug text not null unique,
  definition jsonb not null,
  published boolean not null default false,
  sent int not null default 0, -- forms from visitors in the day that began at sent_since
  sent_since timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant select, update (published, updated_at) on sites to crm_app;
alter table sites enable row level security;
create policy this_workspace on sites to crm_app using (workspace_id = current_workspace());

-- For visitors to a published website. It can add a record and nothing else: no reading, changing or deleting.
do $$ begin
  create role crm_visitor nologin;
exception when duplicate_object or unique_violation then null;
end $$;
grant crm_visitor to current_user;
grant usage on schema public to crm_visitor;
grant insert on records to crm_visitor;
create policy add_only on records for insert to crm_visitor with check (workspace_id = current_workspace());
