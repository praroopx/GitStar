-- What visitors say about a published website. Its owner must never see who reported it, so nobody who works inside a CRM gets
-- a grant, and without a policy the database shows them nothing either. Only our own programs read it.
create table reports (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  reason text not null,
  details text,
  email text,
  handled boolean not null default false, -- the website was taken offline, or may stay
  created_at timestamptz not null default now()
);
create index on reports (workspace_id, created_at);
alter table reports enable row level security;

-- When we took a website offline, see scripts/website.ts. Owners have no grant for this column, so only we can bring it back.
alter table sites add column offline_since timestamptz;

-- Did we take a website of any owner of this CRM offline? They could otherwise publish the same one from a new CRM, at a new address.
-- shortcut: it looks at who owns that CRM now, so someone who hands it to a second account is not held back. Remember the person when that happens.
-- With the rights of whoever made it, because inside one CRM the others can't be seen. It answers for this CRM only, with yes or no.
create function owner_is_offline() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from members here
    join members there on there.user_id = here.user_id and there.role = 'owner'
    join sites on sites.workspace_id = there.workspace_id and sites.offline_since is not null
    where here.workspace_id = current_workspace() and here.role = 'owner'
  )
$$;
revoke execute on function owner_is_offline() from public;
grant execute on function owner_is_offline() to crm_app;

-- Every question to the AI now looks at those of everyone, not only of guests.
drop index ai_requests_created_at_idx;
create index on ai_requests (created_at);
