-- Pothole fleet (tables named fleet_*): drives and events sent in by phones, merged in one place.
-- Project region: Canada (Central). Only the website's server (secret key)
-- reads or writes these tables: row level security is on with no policies,
-- so the public (publishable) key can do nothing here.

-- One row per phone that joined the fleet.
create table public.fleet_devices (
  id          text primary key,                 -- short phone code, e.g. P7K2Q
  name        text not null default '',         -- what the driver called the phone
  token_hash  text not null,                    -- sha-256 of the phone's secret token
  created_at  timestamptz not null default now(),
  last_seen   timestamptz,
  disabled    boolean not null default false
);

-- Each file a phone sent (one drive per file), kept for the record.
create table public.fleet_uploads (
  id          bigint generated always as identity primary key,
  device_id   text not null references public.fleet_devices(id),
  path        text not null,                    -- where the ZIP sits in storage
  status      text not null default 'received', -- received | merged | failed
  counts      jsonb,
  error       text,
  created_at  timestamptz not null default now(),
  merged_at   timestamptz
);
create index on public.fleet_uploads (device_id);

-- One row per drive. drive_key = <phone code>/<DRV id> so two phones never clash.
create table public.fleet_drives (
  drive_key   text primary key,
  device_id   text not null references public.fleet_devices(id),
  drive_id    text not null,                    -- DRV-... as on the phone
  local_id    bigint,                           -- the phone's own record number
  started_at  timestamptz,
  ended_at    timestamptz,
  distance_km numeric,
  record      jsonb not null,                   -- the drive exactly as the phone stores it (route included)
  trace_path  text,                             -- raw 50 Hz trace in storage (8 float32 per sample)
  upload_id   bigint references public.fleet_uploads(id),
  updated_at  timestamptz not null default now()
);
create index on public.fleet_drives (device_id);
create index on public.fleet_drives (started_at);
create index on public.fleet_drives (upload_id);

-- One row per bump or camera sighting. event_key = <phone code>/<EVT id>.
create table public.fleet_events (
  event_key       text primary key,
  device_id       text not null references public.fleet_devices(id),
  drive_key       text not null references public.fleet_drives(drive_key),
  event_id        text not null,                -- EVT-... as on the phone
  local_id        bigint,
  local_linked_id bigint,                       -- camera sighting <-> bump, on the same phone
  t               timestamptz not null,
  lat             double precision,
  lon             double precision,
  source          text,                         -- sensor | camera
  severity        text,
  jolt_g          numeric,
  speed_kmh       numeric,
  label           text,                         -- the person's label (app class id)
  labelled_at     timestamptz,
  suggested       text,                         -- map suggestion (class id)
  record          jsonb not null,               -- the event exactly as the phone stores it (motion window included)
  photo_path      text,
  upload_id       bigint references public.fleet_uploads(id),
  updated_at      timestamptz not null default now()
);
create index on public.fleet_events (drive_key);
create index on public.fleet_events (device_id);
create index on public.fleet_events (upload_id);
create index on public.fleet_events (t);
create index on public.fleet_events (lat, lon);

-- Every label change, from any phone or reviewer, so disagreements can be seen.
create table public.fleet_label_history (
  id         bigint generated always as identity primary key,
  event_key  text not null references public.fleet_events(event_key),
  label      text,
  previous   text,
  by_device  text,
  at         timestamptz not null default now()
);
create index on public.fleet_label_history (event_key);

create or replace function public.fleet_log_label() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.label is not null then
      insert into public.fleet_label_history (event_key, label, previous, by_device) values (new.event_key, new.label, null, new.device_id);
    end if;
  elsif new.label is distinct from old.label then
    insert into public.fleet_label_history (event_key, label, previous, by_device) values (new.event_key, new.label, old.label, new.device_id);
  end if;
  return new;
end $$;

create trigger fleet_events_label_history
after insert or update of label on public.fleet_events
for each row execute function public.fleet_log_label();

alter table public.fleet_devices       enable row level security;
alter table public.fleet_uploads       enable row level security;
alter table public.fleet_drives        enable row level security;
alter table public.fleet_events        enable row level security;
alter table public.fleet_label_history enable row level security;

-- Only the server's secret key may touch these tables.
revoke all on public.fleet_devices, public.fleet_uploads, public.fleet_drives, public.fleet_events, public.fleet_label_history from anon, authenticated;
grant all on public.fleet_devices, public.fleet_uploads, public.fleet_drives, public.fleet_events, public.fleet_label_history to service_role;
revoke execute on function public.fleet_log_label() from public, anon, authenticated;

-- Private storage for uploads, traces, photos and fleet exports.
insert into storage.buckets (id, name, public, file_size_limit)
values ('fleet', 'fleet', false, 52428800)
on conflict (id) do nothing;
