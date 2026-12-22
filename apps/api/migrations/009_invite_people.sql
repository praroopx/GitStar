-- An invite can be sent to an email address, and can make someone an owner.
alter table invites add column email text;
alter table invites drop constraint invites_role_check;
alter table invites add constraint invites_role_check check (role in ('owner', 'member', 'viewer'));
-- One waiting invite for each address. Sending it again replaces the first one.
create unique index on invites (workspace_id, email);

-- One row for each email sent, so nobody can send any number of them to strangers in our name.
create table invite_emails (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user"(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index on invite_emails (user_id, created_at);
grant select, insert, delete on invite_emails to crm_app;
alter table invite_emails enable row level security;
create policy own_emails on invite_emails to crm_app using (user_id = current_setting('app.user_id', true));
