-- Run once in Supabase SQL Editor. No message content is stored.
begin;
create table if not exists public.reddo_workers (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(name) between 1 and 100),
 dialect text not null,
 code_hash text not null unique check (length(code_hash)=64),
 code_suffix text not null,
 active boolean not null default true,
 expires_at timestamptz,
 daily_limit integer check (daily_limit between 1 and 100000),
 usage_day date not null default ((now() at time zone 'UTC')::date),
 used_today integer not null default 0 check (used_today>=0),
 total_requests bigint not null default 0 check (total_requests>=0),
 last_seen timestamptz,
 created_at timestamptz not null default now()
);
alter table public.reddo_workers enable row level security;
revoke all on public.reddo_workers from public, anon, authenticated;
grant select, insert, update, delete on public.reddo_workers to service_role;
drop function if exists public.reddo_access(text,boolean);
create function public.reddo_access(p_hash text, p_consume boolean)
returns table(status text, worker_name text, dialect text, remaining integer, worker_id uuid)
language plpgsql security invoker set search_path = '' as $$
declare w public.reddo_workers%rowtype; today date := (now() at time zone 'UTC')::date; n integer;
begin
 select * into w from public.reddo_workers r where r.code_hash=p_hash for update;
 if not found or not w.active or (w.expires_at is not null and w.expires_at<=now()) then
  return query select 'denied'::text,null::text,null::text,null::integer,null::uuid; return;
 end if;
 n := case when w.usage_day=today then w.used_today else 0 end;
 if p_consume and w.daily_limit is not null and n>=w.daily_limit then
  return query select 'limit'::text,w.name,w.dialect,0,w.id; return;
 end if;
 if p_consume then n:=n+1; end if;
 update public.reddo_workers r set last_seen=now(), usage_day=today, used_today=n,
 total_requests=r.total_requests+case when p_consume then 1 else 0 end where r.id=w.id;
 return query select 'ok'::text,w.name,w.dialect,case when w.daily_limit is null then null else greatest(0,w.daily_limit-n) end,w.id;
end; $$;
revoke all on function public.reddo_access(text,boolean) from public, anon, authenticated;
grant execute on function public.reddo_access(text,boolean) to service_role;
create table if not exists public.reddo_profiles (
 id uuid primary key default gen_random_uuid(),
 worker_id uuid not null references public.reddo_workers(id) on delete cascade,
 name text not null check(length(name) between 1 and 80),
 dialect text not null,
 style text not null check(style in ('local','natural','literal')),
 glossary text not null default '' check(length(glossary)<=1800),
 notes text not null default '' check(length(notes)<=1200),
 created_at timestamptz not null default now(),
 unique(worker_id,name)
);
alter table public.reddo_profiles enable row level security;
revoke all on public.reddo_profiles from public, anon, authenticated;
grant select, insert, update, delete on public.reddo_profiles to service_role;
commit;
