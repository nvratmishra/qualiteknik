// The shape of one daily edition, as the News Lens pipeline exports it (DATA in /news/index.html,
// or /news/edition.json once the pipeline writes it), and of the two-hourly update of the news (/news/live.json).

export interface Article {
  outlet: string;
  country: string;
  region: string;
  owner: string;              // state | public | private | nonprofit
  lean: string;               // "" when there is no agreed label
  title: string;
  link?: string;
  closeness?: string;         // state | involved | outside
  published?: string;
  parent?: string;
  parent_kind?: string;
  withheld?: boolean;         // sanctioned outlet: headline not shown or not linked
  quote?: string;
  note?: string;              // why it is withheld, shown beside the quote (pipeline: withheld.py)
  listed?: boolean;           // run by a listed group: story comparison list only (no game, feed cards or share pictures)
  original?: string;          // the headline in its own language when `title` is an English translation (translate.py)
  lang?: string;              // that language, as an ISO 639-1 code ("es", "zh"...)
}

/** A free-licence file photo of the story's main place or thing, from Wikimedia Commons (pipeline: photos.py). */
export interface Photo {
  src: string;       // 960 px wide (a standard Wikimedia size); the same path with /330px- for small cards
  w: number;
  h: number;
  by: string;        // who took it
  lic: string;       // "CC BY-SA 4.0", "Public domain", "CC0"…
  licUrl?: string;
  page: string;      // the file's page on Wikimedia Commons (author, licence, original)
  of: string;        // what it shows: the Wikipedia article it illustrates ("Kyiv")
}

export interface Story {
  photo?: Photo;               // since 23 Dec 2026, on stories in live.json and more.json
  id: string;
  sid: string;
  title: string;
  body: string;               // the comparison, in short markdown with [n] citations
  articles: Article[];
  involved: string[];
  regions: string[];
  outlets: number;
  pic?: string;               // up to three emoji picked for the story (none for stories about deaths)
  // Only in the two-hourly updates (live.json):
  topic?: string;             // one of TOPICS in lib.ts
  rank?: number;              // 1 = the top story right now
  heat?: number;              // outlets that picked it up in the last 6 hours
  first_seen?: string;        // when News Lens first saw the story (ISO time)
  updated_at?: string;        // when articles last joined it
  written_at?: string;        // when its comparison was written
  delta?: StoryDelta;         // what changed since the update before
}

export interface StoryDelta {
  new: boolean;               // not in the update before
  articles: number;           // articles that joined since then
  outlets: number;            // outlets that joined since then
  countries: string[];        // countries whose outlets joined since then
  rewritten: boolean;         // the comparison was written again with the new coverage
  big: boolean;               // big enough for an alert to people who follow it
  reason: string;
}

export interface RoundOption {
  n: number;
  country: string;
  outlet: string;
  owner: string;
  lean: string;
  title: string;
  link?: string;
  mark?: [number, number];
  sanctioned?: boolean;
}

export interface Round {
  sid: string;
  answer: number;
  enemy: number;              // 2 or more: a rival-sides ("Enemy lines") round
  easy: boolean;
  options: RoundOption[];
  why: string[];
  tell: string;
}

export interface Edition {
  run: string;                // e.g. 2026-11-15_0631
  exported: string;
  stories: Story[];
  rounds: Round[];
  places: Record<string, [number, number]>;
  url?: string;
  flags: Record<string, string>;
  followed?: { outlets: number; english: number; countries: number };   // what the pipeline follows (since 20 Dec 2026)
  live?: { update: string; updated: string };   // set when the stories come from a two-hourly update
}

/** /news/more.json: every story ranked after the top ones, without a comparison (the endless list). */
export interface More {
  kind: "more";
  update: string;
  updated: string;
  stories: Story[];
  flags: Record<string, string>;
}

/** /news/live.json: the news, regrouped every two hours. The day's game stays in the morning edition. */
export interface Live {
  kind: "live";
  update: string;             // e.g. 2026-12-22_0825 (laptop time)
  updated: string;            // ISO time with offset
  stories: Story[];
  topics?: string[];
  followed?: { outlets: number; english: number; countries: number };
  flags: Record<string, string>;
  places: Record<string, [number, number]>;
}

export interface GameState {
  picks: (number | null)[];
  bets: number[];
  hints: boolean[];
}

export interface ReadRec {
  title: string;
  day: string;
  own: Record<string, number>;
  region: Record<string, number>;
  side: Record<string, number>;
  // What the story looked like when it was opened, for "what changed since you last looked" (since 22 Dec 2026):
  at?: string;                // when (ISO)
  n?: number;                 // articles
  outs?: number;              // outlets
  cs?: string[];              // countries of those outlets
  key?: string;               // where they split, then
  w?: string;                 // when the comparison shown was written
  topic?: string;
  involved?: string[];
}
