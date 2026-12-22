-- News Lens: the two-hourly updates (live.json) and the alerts sent about them.
-- Only the server (the site's own database connection) reads or writes these; the app never does.

create table public.lens_updates (
  update_id  text primary key check (char_length(update_id) <= 40),
  updated    timestamptz,
  stories    int not null default 0,
  big        int not null default 0,
  sent       int not null default 0,
  created_at timestamptz not null default now()
);

create table public.lens_alerts (
  id       bigint generated always as identity primary key,
  endpoint text not null references public.lens_push(endpoint) on delete cascade,
  sid      text not null check (char_length(sid) <= 20),
  kind     text not null check (kind in ('update', 'daily')),
  sent_at  timestamptz not null default now()
);
create index lens_alerts_endpoint_sent on public.lens_alerts (endpoint, sent_at desc);

alter table public.lens_updates enable row level security;
alter table public.lens_alerts enable row level security;
revoke all on public.lens_updates, public.lens_alerts from anon, authenticated;
