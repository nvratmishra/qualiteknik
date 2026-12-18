-- A game for an edition the server has not saved yet is accepted only for a recent edition day,
-- so nobody can invent future or far-past editions to pad the leaderboard.
create or replace function public.lens_record_play(p_run text, p_picks smallint[], p_bets smallint[], p_hints boolean[],
                                                   p_right int, p_points int)
returns public.lens_plays
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); ed jsonb; n int; r int; pts int; ok boolean := false; res public.lens_plays;
  d date; today date := (now() at time zone 'America/Vancouver')::date;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if p_run !~ '^\d{4}-\d{2}-\d{2}_\d{4}$' then raise exception 'Unknown edition.'; end if;
  d := to_date(left(p_run, 10), 'YYYY-MM-DD');
  n := coalesce(array_length(p_picks, 1), 0);
  if n < 1 or n > 10 or coalesce(array_length(p_bets, 1), 0) <> n or coalesce(array_length(p_hints, 1), 0) <> n then
    raise exception 'That game is incomplete.';
  end if;
  select e.data -> 'rounds' into ed from public.lens_editions e where e.run = p_run;
  if ed is not null and jsonb_array_length(ed) = n then
    select s.right_count, s.points into r, pts from public.lens_score(ed, p_picks, p_bets, p_hints) s;
    ok := true;
  elsif d between today - 2 and today + 1 then
    r := least(greatest(coalesce(p_right, 0), 0), n);
    pts := least(greatest(coalesce(p_points, 0), 0), 300 * n);
  else
    raise exception 'That edition is not on file yet. Your score is kept on this phone.';
  end if;
  insert into public.lens_plays (user_id, run, day, picks, bets, hints, right_count, rounds, points, checked)
  values (uid, p_run, d, p_picks, p_bets, p_hints, r, n, pts, ok)
  on conflict (user_id, run) do nothing;
  select * into res from public.lens_plays where user_id = uid and run = p_run;
  return res;
end $$;

-- After the server saves an edition, re-score any games that were played before it arrived.
create or replace function public.lens_rescore(p_run text) returns int
language plpgsql security definer set search_path = '' as $$
declare ed jsonb; n int := 0;
begin
  select data -> 'rounds' into ed from public.lens_editions where run = p_run;
  if ed is null then return 0; end if;
  update public.lens_plays p
     set (right_count, points) = (select s.right_count, s.points from public.lens_score(ed, p.picks, p.bets, p.hints) s),
         checked = true
   where p.run = p_run and not p.checked and coalesce(array_length(p.picks, 1), 0) = jsonb_array_length(ed);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.lens_rescore(text) from public, anon, authenticated;
