create table workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null unique references "user"(id) on delete cascade, -- one CRM each until teammates exist
  name text not null,
  created_at timestamptz not null default now()
);

create table blueprints (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  version int not null,
  definition jsonb not null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, version)
);

create table records (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  object_id uuid not null,
  stage_id uuid,
  data jsonb not null, -- keyed by field id
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on records (workspace_id, object_id, created_at desc);

create table ai_requests (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user"(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index on ai_requests (user_id, created_at);
