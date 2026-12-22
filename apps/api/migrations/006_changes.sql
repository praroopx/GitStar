-- Who made each version, what they approved, and which leads it moved to another stage: [{ record, from, to }].
alter table blueprints
  add column user_id text references "user"(id) on delete set null,
  add column lines jsonb not null default '["Made from your description."]', -- so far, every CRM was made that way
  add column restores int, -- the version it went back to
  add column moves jsonb not null default '[]';
alter table blueprints alter column lines drop default;
-- Whoever joined at the very moment that the CRM was made, made it.
update blueprints b set user_id = m.user_id from members m where m.workspace_id = b.workspace_id and m.created_at = b.created_at;
-- A version is never changed or deleted, only added.
grant insert on blueprints to crm_app;

-- Designs and typed changes each have their own daily limit.
alter table ai_requests add column kind text not null default 'design' check (kind in ('design', 'change'));

-- Where a person last put the lead, while a change of the CRM has it in another stage. Rules about a stage leave it alone.
alter table records add column stage_before uuid;

-- Moves made by a change of the CRM are told to open boards, but without the stages, so no rule takes them for a move.
create or replace function note_change() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  changed records := case when tg_op = 'DELETE' then old else new end;
  by_change boolean := coalesce(current_setting('app.changing_crm', true), '') <> '';
begin
  -- When a whole CRM is deleted, its records go too, and then there is nothing to note them in.
  insert into events (workspace_id, object_id, record_id, user_id, kind, stage_from, stage_to)
  select id, changed.object_id, changed.id, nullif(current_setting('app.user_id', true), ''), lower(tg_op),
    case when tg_op <> 'INSERT' and not by_change then old.stage_id end, case when tg_op <> 'DELETE' and not by_change then new.stage_id end
  from workspaces where id = changed.workspace_id;
  return null;
end $$;
