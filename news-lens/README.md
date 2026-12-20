# News Lens app

The phone app for News Lens: today's stories compared across the world's press, and the
Spin the Globe game. It is a web app (installable, works offline) served at
**https://www.qualiteknik.site/lens**, and the same app ships on Google Play through the
wrapper in `../android`.

The daily edition still comes from the laptop pipeline, which publishes `public/news/index.html`
at 6:30 AM Pacific. The app reads that edition (`/news/edition.json` if the pipeline writes one,
otherwise the data inside the page), so nothing in the pipeline has to change.

## Build

```bash
cd news-lens
npm install
npm run build      # type-checks, then writes the app into ../public/lens
```

Commit `public/lens` with the source: the site deploys it as static files, like the pothole app.
`npm run dev` serves the app on its own, but the edition only loads where `/news/` exists, so
test a build through the site (`npm run dev` at the repo root) or on a Vercel preview.

## Where things live

| Path | What it holds |
|---|---|
| `src/nav.tsx` | The navigator: one stack per tab, iPhone or Android motion, edge swipe back, the phone's back button |
| `src/data.ts` | Loads the edition, keeps the last good copy on the phone |
| `src/lib.ts`, `src/ed.ts` | Lenses, coverage counts, scoring and Ed's lines, carried over from the web edition |
| `src/store.ts` | What the phone keeps; the game itself is shared with the web edition (`newslens-play`) |
| `src/supa.ts` | Accounts, streaks, friends, alerts, the brief, the members' list (Supabase) |
| `src/screens/` | Today, Story, Round, Result, Hub (Play tab), Following, Me and the rest |
| `public/sw.js` | Offline copy of the app and the edition; shows push alerts |
| `scripts/make_icons.py` | Draws the icons, the share card and the Android launcher icons |
| `../app/api/lens/daily` | The daily server job (archive copy, re-scoring, alerts), run by Vercel Cron |
| `../supabase/migrations/2026121800*` | The `lens_*` tables and functions |

## Settings that live outside the code

- **Vercel environment variables (Production):** `CRON_SECRET` (any long random text) and
  `LENS_VAPID_PRIVATE_KEY` (the private half of the push keys; the public half is in
  `src/config.ts` and `lib/lens/daily.ts`). `SUPABASE_DB_URL` is already there for the fleet.
- **Supabase > Authentication > URL Configuration:** Site URL `https://www.qualiteknik.site`,
  and add `https://www.qualiteknik.site/lens` to Redirect URLs, or sign-in links land nowhere.
- **Supabase > Authentication > Emails:** the built-in sender only manages a few emails an hour.
  Before launch, connect your own SMTP (Settings > SMTP). To let people type a code as well as
  tap the link, add `{{ .Token }}` to the Magic Link template.
- **Google or Apple sign-in:** switch the provider on in Supabase, then add it to
  `OAUTH_PROVIDERS` in `src/config.ts`.

## Members

Payments are not switched on yet; the paywall collects a founding-members list (`lens_waitlist`).
To make someone a member by hand (a tester, say), in the Supabase SQL editor:

```sql
insert into lens_members (user_id, plan, source)
select id, 'founding', 'manual' from auth.users where email = 'someone@example.com';
```

## Google Play

`../android` is a Trusted Web Activity: Android opens the web app full screen, with its own icon,
splash screen and notifications. Open the folder in Android Studio, then Build > Generate Signed
App Bundle with your upload key. For the app to open without a browser bar, the site must publish
`public/.well-known/assetlinks.json` with the app's signing certificate fingerprint (Play Console >
your app > Setup > App signing > SHA-256).
