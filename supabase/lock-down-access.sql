-- ============================================================
-- Lock down business data — run in Supabase > SQL Editor
--
-- Problem: clients, payments, tasks and content_events could be read by
-- anyone holding the website's public key, and any logged-in client could
-- read every client's records and edit client rows.
--
-- After this script:
--   admin   full access
--   editor  content calendar, plus reading client rows (the calendar needs them)
--   client  reads only their own records; can request tasks for themselves
--   public  nothing
--
-- "Restrictive" policies apply on top of any existing policy, so older loose
-- policies stop mattering without being deleted. No data is changed.
-- Requires portal-client-access.sql. Safe to run multiple times.
-- ============================================================

begin;

create or replace function public.has_role(variadic roles text[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = any(roles)
  );
$$;

do $$
declare
  t         text;
  can_read  text;
  can_write text;
  can_add   text;
begin
  foreach t in array array['clients', 'payments', 'invoices', 'invoice_items', 'expenses', 'tasks', 'content_events']
  loop
    can_read := case t
      when 'clients' then
        'public.has_role(''admin'', ''editor'') or id = public.current_client_id()'
      when 'content_events' then
        'public.has_role(''admin'', ''editor'') or client_id = public.current_client_id()'
      when 'invoice_items' then
        'public.has_role(''admin'') or exists (select 1 from public.invoices i where i.id = invoice_id and i.client_id = public.current_client_id())'
      when 'expenses' then
        'public.has_role(''admin'')'
      else
        'public.has_role(''admin'') or client_id = public.current_client_id()'
    end;
    can_write := case t
      when 'content_events' then 'public.has_role(''admin'', ''editor'')'
      else 'public.has_role(''admin'')'
    end;
    can_add := case t
      when 'tasks' then
        'public.has_role(''admin'') or (client_id = public.current_client_id() and requested_by = ''client'' and status = ''todo'')'
      else can_write
    end;

    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists "allow read" on public.%I', t);
    execute format('drop policy if exists "allow insert" on public.%I', t);
    execute format('drop policy if exists "allow update" on public.%I', t);
    execute format('drop policy if exists "allow delete" on public.%I', t);
    execute format('drop policy if exists "limit read" on public.%I', t);
    execute format('drop policy if exists "limit insert" on public.%I', t);
    execute format('drop policy if exists "limit update" on public.%I', t);
    execute format('drop policy if exists "limit delete" on public.%I', t);

    execute format('create policy "allow read" on public.%I for select to authenticated using (%s)', t, can_read);
    execute format('create policy "allow insert" on public.%I for insert to authenticated with check (%s)', t, can_add);
    execute format('create policy "allow update" on public.%I for update to authenticated using (%s) with check (%s)', t, can_write, can_write);
    execute format('create policy "allow delete" on public.%I for delete to authenticated using (%s)', t, can_write);

    execute format('create policy "limit read" on public.%I as restrictive for select to public using (%s)', t, can_read);
    execute format('create policy "limit insert" on public.%I as restrictive for insert to public with check (%s)', t, can_add);
    execute format('create policy "limit update" on public.%I as restrictive for update to public using (%s) with check (%s)', t, can_write, can_write);
    execute format('create policy "limit delete" on public.%I as restrictive for delete to public using (%s)', t, can_write);
  end loop;
end $$;

commit;
