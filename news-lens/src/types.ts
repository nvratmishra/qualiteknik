// The shape of one daily edition, as the News Lens pipeline exports it (DATA in /news/index.html,
// or /news/edition.json once the pipeline writes it).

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
}

export interface Story {
  id: string;
  sid: string;
  title: string;
  body: string;               // the comparison, in short markdown with [n] citations
  articles: Article[];
  involved: string[];
  regions: string[];
  outlets: number;
  pic?: string;               // up to three emoji picked for the story (none for stories about deaths)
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
}
