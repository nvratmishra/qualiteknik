-- News Lens app (tables named lens_*). Readers sign in with Supabase Auth (email link or code).
-- Same Canada (Central) project as the pothole fleet; nothing here touches the fleet_* tables.
--
-- Who can do what:
--   * A signed-in reader reads and edits only their own rows (row level security).
--   * Scores are worked out by the database from the edition's answers (lens_record_play),
--     so a reader cannot type in their own points.
--   * Push subscriptions, the email brief and the members waitlist are written only through
--     the functions below; nobody can read those lists with the public key.
--   * lens_members and lens_editions are written only by the website's server (secret key)
--     or by hand in SQL. Members can read the edition archive.

/* Profiles --------------------------------------------------------- */

create table public.lens_profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),
  invite_code  text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  follows      text[] not null default '{}',
  prefs        jsonb not null default '{}',
  created_at   timestamptz not null default now()
);
alter table public.lens_profiles enable row level security;
create policy "read own profile" on public.lens_profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "create own profile" on public.lens_profiles for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "edit own profile" on public.lens_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke insert, update on public.lens_profiles from anon, authenticated;
grant insert (user_id, display_name, follows, prefs) on public.lens_profiles to authenticated;
grant update (display_name, follows, prefs) on public.lens_profiles to authenticated;

/* Members (the paid tier) ------------------------------------------ */

create table public.lens_members (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  plan       text not null default 'founding',
  status     text not null default 'active' check (status in ('active', 'cancelled', 'expired')),
  source     text not null default 'manual',          -- manual | stripe | google_play
  since      timestamptz not null default now(),
  renews_at  timestamptz                              -- null: no end date
);
alter table public.lens_members enable row level security;
create policy "read own membership" on public.lens_members for select to authenticated
  using (user_id = (select auth.uid()));

create function public.lens_is_member(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.lens_members m
                 where m.user_id = uid and m.status = 'active' and (m.renews_at is null or m.renews_at > now()));
$$;

/* Editions (a copy of each day's data, for scoring and the archive) --- */

create table public.lens_editions (
  run       text primary key check (run ~ '^\d{4}-\d{2}-\d{2}_\d{4}$'),
  day       date not null,
  stories   int not null default 0,
  rounds    int not null default 0,
  data      jsonb not null,
  saved_at  timestamptz not null default now()
);
alter table public.lens_editions enable row level security;
create policy "members read the archive" on public.lens_editions for select to authenticated
  using (public.lens_is_member((select auth.uid())));

/* Plays ------------------------------------------------------------- */

create table public.lens_plays (
  user_id     uuid not null references auth.users(id) on delete cascade,
  run         text not null check (run ~ '^\d{4}-\d{2}-\d{2}_\d{4}$'),
  day         date not null,
  picks       smallint[] not null,
  bets        smallint[] not null,
  hints       boolean[] not null,
  right_count smallint not null check (right_count between 0 and 10),
  rounds      smallint not null check (rounds between 1 and 10),
  points      int not null check (points between 0 and 3000),
  checked     boolean not null default false,             -- scored against a saved edition
  finished_at timestamptz not null default now(),
  primary key (user_id, run)
);
create index on public.lens_plays (finished_at);
alter table public.lens_plays enable row level security;
create policy "read own plays" on public.lens_plays for select to authenticated
  using (user_id = (select auth.uid()));

-- Scoring, the same rules as the game: right = 100 x bet (50 x bet with Ed's red pen); wrong = -50 x (bet - 1); never below 0.
create function public.lens_score(rounds jsonb, picks smallint[], bets smallint[], hints boolean[],
                                  out right_count int, out points int)
language plpgsql immutable set search_path = '' as $$
declare i int; n int := coalesce(jsonb_array_length(rounds), 0); ans int; b int; w int; total int := 0;
begin
  right_count := 0;
  for i in 0 .. n - 1 loop
    ans := (rounds -> i ->> 'answer')::int;
    b := least(3, greatest(1, coalesce(bets[i + 1], 1)));
    w := case when coalesce(hints[i + 1], false) then 50 else 100 end;
    if picks[i + 1] is not null and picks[i + 1] = ans then
      right_count := right_count + 1; total := total + w * b;
    elsif picks[i + 1] is not null then
      total := total - 50 * (b - 1);
    end if;
  end loop;
  points := greatest(0, total);
end $$;

-- Saves a finished game once per edition. If the edition is saved, the score is worked out here;
-- if not yet, the app's own count is kept (capped) and checked later when the edition arrives.
create function public.lens_record_play(p_run text, p_picks smallint[], p_bets smallint[], p_hints boolean[],
                                        p_right int, p_points int)
returns public.lens_plays
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); ed jsonb; n int; r int; pts int; ok boolean := false; res public.lens_plays;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if p_run !~ '^\d{4}-\d{2}-\d{2}_\d{4}$' then raise exception 'Unknown edition.'; end if;
  n := coalesce(array_length(p_picks, 1), 0);
  if n < 1 or n > 10 or coalesce(array_length(p_bets, 1), 0) <> n or coalesce(array_length(p_hints, 1), 0) <> n then
    raise exception 'That game is incomplete.';
  end if;
  select e.data -> 'rounds' into ed from public.lens_editions e where e.run = p_run;
  if ed is not null and jsonb_array_length(ed) = n then
    select s.right_count, s.points into r, pts from public.lens_score(ed, p_picks, p_bets, p_hints) s;
    ok := true;
  else
    r := least(greatest(coalesce(p_right, 0), 0), n);
    pts := least(greatest(coalesce(p_points, 0), 0), 300 * n);
  end if;
  insert into public.lens_plays (user_id, run, day, picks, bets, hints, right_count, rounds, points, checked)
  values (uid, p_run, to_date(left(p_run, 10), 'YYYY-MM-DD'), p_picks, p_bets, p_hints, r, n, pts, ok)
  on conflict (user_id, run) do nothing;
  select * into res from public.lens_plays where user_id = uid and run = p_run;
  return res;
end $$;

/* Streak freezes (a member perk: two a month) ----------------------- */

create table public.lens_freezes (
  user_id    uuid not null references auth.users(id) on delete cascade,
  day        date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.lens_freezes enable row level security;
create policy "read own freezes" on public.lens_freezes for select to authenticated
  using (user_id = (select auth.uid()));

/* Streaks and stats -------------------------------------------------- */

-- A streak counts editions in a row, not calendar days: a day with no edition never breaks it.
-- Edition days are the days anyone played or an edition was saved. Frozen days count as played.
create function public.lens_streaks(uid uuid, out current_streak int, out best_streak int)
language sql stable security definer set search_path = '' as $$
  with days as (
    select d, row_number() over (order by d) as idx
    from (select day as d from public.lens_editions union select day from public.lens_plays) x
  ), mine as (
    select distinct d from (select day as d from public.lens_plays where user_id = uid
                            union select day from public.lens_freezes where user_id = uid) y
  ), marked as (
    select days.idx, days.idx - row_number() over (order by days.idx) as grp
    from days join mine using (d)
  ), runs as (
    select grp, count(*)::int as len, max(idx) as last_idx from marked group by grp
  )
  select coalesce((select r.len from runs r
                   where r.last_idx >= (select max(idx) from days) - 1
                   order by r.last_idx desc limit 1), 0),
         coalesce((select max(len) from runs), 0);
$$;
revoke execute on function public.lens_streaks(uuid) from public, anon, authenticated;

create function public.lens_my_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); s record; result jsonb;
begin
  if uid is null then return null; end if;
  select * into s from public.lens_streaks(uid);
  select jsonb_build_object(
    'games', count(*), 'right', coalesce(sum(right_count), 0), 'rounds', coalesce(sum(rounds), 0),
    'points', coalesce(sum(points), 0),
    'streak', s.current_streak, 'best', s.best_streak,
    'member', public.lens_is_member(uid),
    'freezes_left', case when public.lens_is_member(uid) then 2 - (select count(*) from public.lens_freezes f
                      where f.user_id = uid and f.created_at >= date_trunc('month', now() at time zone 'America/Vancouver') at time zone 'America/Vancouver') else 0 end,
    'week', (select coalesce(jsonb_agg(distinct (p.finished_at at time zone 'America/Vancouver')::date), '[]')
             from public.lens_plays p where p.user_id = uid and p.finished_at > now() - interval '8 days'),
    'last_day', (select max(day) from public.lens_plays p where p.user_id = uid)
  ) into result from public.lens_plays where user_id = uid;
  return result;
end $$;

-- A member can freeze a missed edition day from the last three days, twice a month.
create function public.lens_use_freeze(p_day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); used int;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if not public.lens_is_member(uid) then raise exception 'Streak freezes are a member perk.'; end if;
  if p_day < (now() at time zone 'America/Vancouver')::date - 3 or p_day > (now() at time zone 'America/Vancouver')::date then
    raise exception 'You can only freeze one of the last three days.';
  end if;
  select count(*) into used from public.lens_freezes f
   where f.user_id = uid and f.created_at >= date_trunc('month', now() at time zone 'America/Vancouver') at time zone 'America/Vancouver';
  if used >= 2 then raise exception 'You have used both freezes this month.'; end if;
  insert into public.lens_freezes (user_id, day) values (uid, p_day) on conflict do nothing;
  return public.lens_my_stats();
end $$;

/* Friends and the weekly leaderboard --------------------------------- */

create table public.lens_friends (
  user_id    uuid not null references auth.users(id) on delete cascade,
  friend_id  uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);
create index on public.lens_friends (friend_id);
alter table public.lens_friends enable row level security;
create policy "read own friends" on public.lens_friends for select to authenticated
  using (user_id = (select auth.uid()));

-- Following an invite link makes two readers friends, both ways. Returns the friend's name.
create function public.lens_add_friend(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); fid uuid; fname text;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  select user_id, display_name into fid, fname from public.lens_profiles where invite_code = trim(p_code);
  if fid is null then raise exception 'That invite link has expired or is wrong.'; end if;
  if fid = uid then raise exception 'That is your own invite link.'; end if;
  insert into public.lens_friends (user_id, friend_id) values (uid, fid), (fid, uid) on conflict do nothing;
  return coalesce(nullif(fname, ''), 'A reader');
end $$;

create function public.lens_remove_friend(p_friend uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.lens_friends
   where (user_id = auth.uid() and friend_id = p_friend) or (user_id = p_friend and friend_id = auth.uid());
$$;

-- You and your friends this week (Monday to Sunday, Pacific time).
create function public.lens_leaderboard()
returns table (user_id uuid, display_name text, is_me boolean, week_points int, week_games int, streak int)
language sql stable security definer set search_path = '' as $$
  with people as (
    select auth.uid() as uid
    union select f.friend_id from public.lens_friends f where f.user_id = auth.uid()
  ), wk as (
    select date_trunc('week', now() at time zone 'America/Vancouver') at time zone 'America/Vancouver' as start
  )
  select p.uid, coalesce(nullif(pr.display_name, ''), 'A reader'), p.uid = auth.uid(),
         coalesce((select sum(pl.points) from public.lens_plays pl, wk where pl.user_id = p.uid and pl.finished_at >= wk.start), 0)::int,
         coalesce((select count(*) from public.lens_plays pl, wk where pl.user_id = p.uid and pl.finished_at >= wk.start), 0)::int,
         (select s.current_streak from public.lens_streaks(p.uid) s)
  from people p left join public.lens_profiles pr on pr.user_id = p.uid
  where auth.uid() is not null
  order by 4 desc, 2;
$$;

/* Reading history (for the reading mix and the weekly blind-spot report) */

create table public.lens_reads (
  user_id  uuid not null references auth.users(id) on delete cascade,
  run      text not null,
  sid      text not null,
  title    text not null default '',
  own      jsonb not null default '{}',
  region   jsonb not null default '{}',
  side     jsonb not null default '{}',
  read_at  timestamptz not null default now(),
  primary key (user_id, run, sid)
);
alter table public.lens_reads enable row level security;
create policy "read own history" on public.lens_reads for select to authenticated using (user_id = (select auth.uid()));
create policy "add own history" on public.lens_reads for insert to authenticated with check (user_id = (select auth.uid()));
create policy "update own history" on public.lens_reads for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "forget own history" on public.lens_reads for delete to authenticated using (user_id = (select auth.uid()));

/* Push alerts ---------------------------------------------------------- */

-- One row per phone or browser that allowed alerts. Knowing the (secret, unguessable) endpoint is what lets
-- a browser change or remove its own row; nobody can list the rows with the public key.
create table public.lens_push (
  endpoint   text primary key check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh     text not null check (char_length(p256dh) <= 200),
  auth       text not null check (char_length(auth) <= 100),
  user_id    uuid references auth.users(id) on delete set null,
  prefs      jsonb not null default '{}',
  follows    text[] not null default '{}',
  tz         text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_daily date,
  failures   int not null default 0
);
alter table public.lens_push enable row level security;

create function public.lens_push_save(p_endpoint text, p_p256dh text, p_auth text, p_prefs jsonb, p_follows text[], p_tz text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(array_length(p_follows, 1), 0) > 60 then raise exception 'Too many follows.'; end if;
  insert into public.lens_push (endpoint, p256dh, auth, user_id, prefs, follows, tz)
  values (p_endpoint, p_p256dh, p_auth, auth.uid(), coalesce(p_prefs, '{}'), coalesce(p_follows, '{}'), left(p_tz, 64))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth,
    user_id = coalesce(excluded.user_id, public.lens_push.user_id), prefs = excluded.prefs,
    follows = excluded.follows, tz = excluded.tz, updated_at = now(), failures = 0;
end $$;

create function public.lens_push_drop(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.lens_push where endpoint = p_endpoint;
$$;

/* The email brief and the members waitlist ------------------------------ */

create table public.lens_brief (
  email           text primary key check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  freq            text not null default 'daily' check (freq in ('daily', 'weekly')),
  user_id         uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  unsubscribed_at timestamptz
);
alter table public.lens_brief enable row level security;

create function public.lens_brief_join(p_email text, p_freq text) returns void
language sql security definer set search_path = '' as $$
  insert into public.lens_brief (email, freq, user_id) values (lower(trim(p_email)), p_freq, auth.uid())
  on conflict (email) do update set freq = excluded.freq, unsubscribed_at = null,
    user_id = coalesce(excluded.user_id, public.lens_brief.user_id);
$$;

create table public.lens_waitlist (
  email      text primary key check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  user_id    uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.lens_waitlist enable row level security;

create function public.lens_waitlist_join(p_email text) returns void
language sql security definer set search_path = '' as $$
  insert into public.lens_waitlist (email, user_id) values (lower(trim(p_email)), auth.uid())
  on conflict (email) do update set user_id = coalesce(excluded.user_id, public.lens_waitlist.user_id);
$$;

/* Who may call what ------------------------------------------------------ */

revoke execute on function public.lens_record_play(text, smallint[], smallint[], boolean[], int, int) from public, anon;
revoke execute on function public.lens_my_stats() from public, anon;
revoke execute on function public.lens_use_freeze(date) from public, anon;
revoke execute on function public.lens_add_friend(text) from public, anon;
revoke execute on function public.lens_remove_friend(uuid) from public, anon;
revoke execute on function public.lens_leaderboard() from public, anon;
grant execute on function public.lens_record_play(text, smallint[], smallint[], boolean[], int, int) to authenticated;
grant execute on function public.lens_my_stats() to authenticated;
grant execute on function public.lens_use_freeze(date) to authenticated;
grant execute on function public.lens_add_friend(text) to authenticated;
grant execute on function public.lens_remove_friend(uuid) to authenticated;
grant execute on function public.lens_leaderboard() to authenticated;
revoke execute on function public.lens_is_member(uuid) from public, anon;
grant execute on function public.lens_is_member(uuid) to authenticated;
