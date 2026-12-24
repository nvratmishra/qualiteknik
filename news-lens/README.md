# News Lens app

The phone app for News Lens: today's stories compared across the world's press, and the
Spin the Globe game. It is a web app (installable, works offline) served at
**https://www.qualiteknik.site/lens**, and the same app ships on Google Play through the
wrapper in `../android`.

Two things come from the laptop pipeline:

- **The morning edition**, `public/news/index.html`, at 6:30 AM Pacific: the day's game (Spin the
  Globe) and the stories its rounds come from. Everyone plays the same five rounds all day.
- **The two-hourly update**, `public/news/live.json` (since 22 Dec 2026): the news itself, regrouped
  after every collect and ranked by what is growing now, with each story's topic, when it was first
  seen, when it last grew, and what changed since the update before. The app's news screens use
  it; if it is missing or older than the morning edition, they fall back to the edition's stories.

The app checks for a newer update when it opens or comes back to the front, and every ten
minutes while open; an update that arrives while someone is reading waits behind a
"New stories" button.

Since 23 Dec 2026:

- **The list keeps going.** The front page shows the top 10; below them, ranks 11 to 100 load ten at
  a time as the reader scrolls (`public/news/more.json`, written with `live.json`; ranks past 14 have
  no written comparison). After every 10 stories comes one card (`src/feed.tsx`): a quick "which
  country's press wrote this headline?", a blind spot further down the list, a topic or place worth
  following, or the reading streak. Stories about deaths or injuries never become questions (the
  game's rule).
- **Reading streak.** A day counts when the reader opens 3 different stories (on the phone's own
  calendar; kept on the phone, `readDays` in `src/store.ts`). It shows on the front page, the Me tab
  and in the list; the phone sends it with its alert settings, and the 8 AM alert mentions a streak
  that's still going.
- **Photos.** Every story has a file photo of the place or thing it's about: free-licence photos from
  Wikimedia Commons (public domain, CC0, CC BY or CC BY-SA; never people), picked by the pipeline
  (`photos.py`: two AI-named Wikipedia articles per story, then the story's country and its capital) and
  shown big, with their credit, everywhere they appear: the list cards, the lead story, the story page
  and the share pictures (`src/photo.tsx`). Stories about people killed or hurt only get a photo of a
  place. Stories about the same place get different photos; a repeat only when nothing else fits.
- **Share cards.** Every story has a short link, `/n/<sid>`, that opens it in the app and shows a
  preview card in chats, and two pictures drawn by the site from the latest update:
  `/n/<sid>/card.png` (1200 x 630, the link preview) and `/n/<sid>/post.png` (1080 x 1350, to post
  on Instagram or a WhatsApp status). The app's Share sheet offers both. See `../lib/lens/share.tsx`;
  its fonts (the app's own three, SIL Open Font License) are in `../lib/lens/fonts`.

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
| `src/data.ts` | Loads the edition and the latest update, keeps the last good copies on the phone, merges them (`newsView`) |
| `src/lib.ts`, `src/ed.ts` | Lenses, coverage counts, scoring and Ed's lines; topics, "New"/"Updated", "since you looked" and the For you order (`forYou`) |
| `src/store.ts` | What the phone keeps; the game itself is shared with the web edition (`newslens-play`) |
| `src/supa.ts` | Accounts, streaks, friends, alerts, the brief, the members' list (Supabase) |
| `src/screens/` | Today, Story, Round, Result, Hub (Play tab), Following, Me and the rest |
| `public/sw.js` | Offline copy of the app and the edition; shows push alerts |
| `scripts/make_icons.py` | Draws the icons, the share card and the Android launcher icons |
| `../app/api/lens/daily` | The daily server job (archive copy, re-scoring, the morning alert), run by Vercel Cron |
| `../app/api/lens/tick` | Alerts for big updates on followed stories; the pipeline calls it after each update goes live |
| `../lib/lens/` | The server side of both: `daily.ts`, `updates.ts`, and `push.ts` (what they share); `share.tsx`, the share pictures |
| `../app/n/[sid]` | The share link (`/n/<sid>`) and its pictures (`card.png`, `post.png`) |
| `../supabase/migrations/2026121800*`, `20261222*` | The `lens_*` tables and functions; `lens_updates` and `lens_alerts` for the update alerts |

## Settings that live outside the code

- **Vercel environment variables (Production):** `CRON_SECRET` (any long random text) and
  `LENS_VAPID_PRIVATE_KEY` (the private half of the push keys; the public half is in
  `src/config.ts` and `lib/lens/push.ts`). `SUPABASE_DB_URL` is already there for the fleet.
- **Supabase > Authentication > URL Configuration:** Site URL `https://www.qualiteknik.site`,
  and add `https://www.qualiteknik.site/lens` to Redirect URLs, or sign-in links land nowhere.
- **Supabase > Authentication > Emails:** the built-in sender only manages a few emails an hour.
  Before launch, connect your own SMTP (Settings > SMTP). To let people type a code as well as
  tap the link, add `{{ .Token }}` to the Magic Link template.
- **Follows and alerts:** a follow is a country, a region, or a topic written `topic:Tech`; the
  same rules match them in `src/lib.ts` and `lib/lens/push.ts`. Big-update alerts go to phones
  that follow the story, at most two a day, never between 10 PM and 7 AM on the phone's clock.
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
