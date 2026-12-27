-- Reddo Translate V6.2: additive migration. Run once before deploying code.
begin;
create table if not exists public.reddo_company_profiles (
 id uuid primary key default gen_random_uuid(),
 name text not null unique check (length(name) between 1 and 80),
 dialect text not null,
 style text not null check (style in ('local','natural','literal')),
 glossary text not null default '' check (length(glossary)<=1800),
 notes text not null default '' check (length(notes)<=1200),
 gender text not null default 'unspecified' check (gender in ('unspecified','feminine','masculine','neutral')),
 avoid text not null default '' check (length(avoid)<=600),
 scope text not null default 'disabled' check (scope in ('global','assigned','disabled')),
 worker_ids uuid[] not null default '{}' check (cardinality(worker_ids)<=1000 and array_position(worker_ids,null) is null),
 created_at timestamptz not null default now(),
 check (scope <> 'assigned' or cardinality(worker_ids)>0)
);
alter table public.reddo_company_profiles enable row level security;
revoke all on public.reddo_company_profiles from public, anon, authenticated;
grant select, insert, update, delete on public.reddo_company_profiles to service_role;
commit;
-- Verification: RLS should be true, public grants false, service grant true.
select c.relrowsecurity as rls_enabled,
 has_table_privilege('anon',c.oid,'SELECT') as anon_read,
 has_table_privilege('authenticated',c.oid,'SELECT') as authenticated_read,
 has_table_privilege('service_role',c.oid,'SELECT') as server_read
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname='reddo_company_profiles';
