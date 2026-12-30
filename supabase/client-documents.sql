-- ============================================================
-- Client documents + e-signing — run in Supabase > SQL Editor
--
-- Adds two new tables. Does not change existing tables or data.
-- Requires portal-client-access.sql (uses current_client_id()).
-- Safe to run multiple times.
-- ============================================================

create table if not exists public.client_documents (
  id                 uuid primary key default gen_random_uuid(),
  client_id          uuid not null references public.clients(id) on delete cascade,
  kind               text not null default 'contract'
                     check (kind in ('proposal', 'contract', 'scope', 'onboarding', 'other')),
  title              text not null,
  version            int  not null default 1,
  status             text not null default 'draft'
                     check (status in ('draft', 'sent', 'viewed', 'signed', 'declined', 'void')),
  requires_signature boolean not null default true,
  is_test            boolean not null default false,
  body               text not null default '',
  plan               text not null default '',
  content_hash       text,
  sent_at            timestamptz,
  viewed_at          timestamptz,
  signed_at          timestamptz,
  created_at         timestamptz not null default now(),
  check (status = 'draft' or content_hash is not null)
);

create index if not exists client_documents_client_idx
  on public.client_documents (client_id, created_at desc);

create table if not exists public.document_signatures (
  id              uuid primary key default gen_random_uuid(),
  document_id     uuid not null references public.client_documents(id) on delete cascade,
  party           text not null default 'client' check (party in ('client', 'provider')),
  user_id         uuid not null,
  signer_name     text not null,
  signer_email    text not null,
  signature_image text not null,
  consent_text    text not null,
  content_hash    text not null,
  ip_address      text,
  user_agent      text,
  signed_at       timestamptz not null default now(),
  unique (document_id, party)
);

-- ── Locking: text is frozen once sent; signed documents are frozen entirely ──
create or replace function public.guard_client_document()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'signed' and not old.is_test then
      raise exception 'Signed documents cannot be deleted';
    end if;
    return old;
  end if;
  if old.status = 'signed' then
    raise exception 'Signed documents cannot be changed';
  end if;
  if old.status <> 'draft' and (
       new.status = 'draft'
    or (new.client_id, new.kind, new.title, new.version, new.requires_signature,
        new.is_test, new.body, new.plan, new.content_hash)
       is distinct from
       (old.client_id, old.kind, old.title, old.version, old.requires_signature,
        old.is_test, old.body, old.plan, old.content_hash)
  ) then
    raise exception 'Sent documents are locked. Create a new version instead.';
  end if;
  return new;
end $$;

drop trigger if exists guard_client_document on public.client_documents;
create trigger guard_client_document
before update or delete on public.client_documents
for each row execute function public.guard_client_document();

create or replace function public.guard_document_signature()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'Signatures cannot be changed';
  end if;
  -- When the parent document is being deleted it is already gone here,
  -- and guard_client_document has already approved the delete.
  if exists (select 1 from public.client_documents where id = old.document_id and not is_test) then
    raise exception 'Signatures cannot be deleted';
  end if;
  return old;
end $$;

drop trigger if exists guard_document_signature on public.document_signatures;
create trigger guard_document_signature
before update or delete on public.document_signatures
for each row execute function public.guard_document_signature();

-- ── Signing: records the signature and marks the document signed in one step ──
create or replace function public.sign_client_document(
  p_document_id uuid, p_client_id uuid, p_user_id uuid, p_name text, p_email text,
  p_signature text, p_consent text, p_hash text, p_ip text, p_user_agent text
) returns void
language plpgsql security definer set search_path = public as $$
declare d public.client_documents;
begin
  select * into d from public.client_documents
  where id = p_document_id and client_id = p_client_id
  for update;

  if not found then raise exception 'Document not found'; end if;
  if not d.requires_signature or d.status not in ('sent', 'viewed') then
    raise exception 'This document is not open for signing';
  end if;
  if d.content_hash is distinct from p_hash then
    raise exception 'The document text does not match';
  end if;

  insert into public.document_signatures
    (document_id, user_id, signer_name, signer_email, signature_image,
     consent_text, content_hash, ip_address, user_agent)
  values
    (p_document_id, p_user_id, p_name, p_email, p_signature,
     p_consent, p_hash, p_ip, p_user_agent);

  update public.client_documents
  set status = 'signed', signed_at = now(), viewed_at = coalesce(viewed_at, now())
  where id = p_document_id;
end $$;

revoke all on function public.sign_client_document(uuid, uuid, uuid, text, text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.sign_client_document(uuid, uuid, uuid, text, text, text, text, text, text, text)
  to service_role;

-- ── Access: clients read only their own, never drafts. All writes go through the server. ──
alter table public.client_documents    enable row level security;
alter table public.document_signatures enable row level security;

revoke all on public.client_documents, public.document_signatures from anon, authenticated;
grant select on public.client_documents, public.document_signatures to authenticated;
grant all    on public.client_documents, public.document_signatures to service_role;

drop policy if exists "portal client reads own documents" on public.client_documents;
create policy "portal client reads own documents"
on public.client_documents for select to authenticated
using (client_id = public.current_client_id() and status <> 'draft');

drop policy if exists "portal client reads own signatures" on public.document_signatures;
create policy "portal client reads own signatures"
on public.document_signatures for select to authenticated
using (exists (
  select 1 from public.client_documents d
  where d.id = document_id and d.client_id = public.current_client_id()
));

notify pgrst, 'reload schema';
