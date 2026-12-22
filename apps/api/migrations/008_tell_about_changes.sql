-- A new version of a CRM is told to open boards like a change of a lead. It is about no list and no lead, so it carries
-- the id of the CRM in both places: no rule can fit it, and a board that hears about another list loads its page again.
create function note_version() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into events (workspace_id, object_id, record_id, user_id, kind) values (new.workspace_id, new.workspace_id, new.workspace_id, new.user_id, 'update');
  return null;
end $$;

create trigger note_version after insert on blueprints for each row when (new.version > 1) execute function note_version();
