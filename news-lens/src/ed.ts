import type { Edition, GameState } from "./types";
import { isRight, score, the } from "./lib";

/* Ed is a made-up night editor. His stock lines are below (the same ones the web edition uses);
   his one line per round about the headlines ("tell") comes with the data, checked against the headlines shown.
   He teases the wording and the player, never the people in the news. */

export const TEASE = ["Warm-up. Somebody was very pleased with this headline.", "Read the adjectives. Adjectives always talk.",
  "Ask yourself who would bother to put it this way.", "Look at what they counted, and what they left out.", "Last one. Bet like you mean it."];
export const WARTEASE = ["Two governments, one event, and not one fact in common.", "Whoever wrote this was not trying to be liked.",
  "Listen for a newsroom that has picked a side.", "Rivals read the same facts and file different stories.", "One of these papers works for the people in the story."];
export const SAY: Record<string, string[]> = {
  ok1: ["Correct. Only a hunch, you said. Have the courage of your convictions.", "Right, and you barely bet. A coward's win is still a win.",
    "Yes. Quietly, modestly, correctly. How dull of you.", "Correct. I'd have bet more, but I've read forty thousand of these.", "Right. You whispered it, but you were right."],
  ok2: ["Correct, and you said you were sure. Annoying. Carry on.", "Right. Confidence backed by evidence. Rare in this business.",
    "Yes. Sure and correct. Don't let it go to your head.", "Correct. Somebody has been reading past the first paragraph.", "Right. I checked twice, hoping you were wrong."],
  ok3: ["You bet your byline and kept it. I'm almost impressed.", "Correct at triple stakes. Show-off.",
    "Right. That was skill or nerve, and I respect both.", "Bet the lot, won the lot. Drinks are on you.", "Correct. Front-page stuff. I won't say it twice."],
  no1: ["Wrong, but only a hunch. No harm done, except to your pride.", "No. Good thing you bet small. Your caution, at least, works.",
    "Wrong. A cheap lesson, though.", "Not that one. You hedged, and wisely.", "No. A hunch is a guess with a hat on."],
  no2: ["\"Sure\", you said. The word you wanted was \"hopeful\".", "Wrong, and confidently. The most dangerous kind.",
    "No. Minus fifty. I'll put it on your tab.", "Sure and wrong. You'd make a fine columnist.", "Wrong. That certainty of yours needs a fact-check."],
  no3: ["You bet your byline. I'll have it framed.", "Wrong at triple stakes. Magnificent. Do it again.",
    "Bet the lot, lost the lot. This is why editors exist.", "No. Minus a hundred. Careers have been built on less.", "Spectacularly wrong. I admire the commitment."],
};
// rows: how many you got right (most, some, few); columns: how you bet (timid, measured, bold)
export const VERDICTS: [string, string][][] = [
  [["The Quiet Know-It-All", "Right nearly every time and too modest to bet on it. I find that suspicious."],
    ["The Foreign Correspondent", "You read the world's press like someone who has filed from most of it. I've nothing to add, which pains me."],
    ["The Front-Page Menace", "Loud and right. The worst combination for the rest of us."]],
  [["The Careful Skimmer", "Some right, some wrong, nothing ventured. You read the news the way people eat salad."],
    ["The Desk Regular", "A respectable shift. You caught the obvious tells and walked straight past the subtle ones."],
    ["The Confident Columnist", "Half right, fully certain. There's a weekly slot waiting for you somewhere."]],
  [["The Jet-Lagged Tourist", "Wrong, but humbly. You knew you were lost, which is more than most."],
    ["The Lost Luggage", "Your guesses flew to one country and the headlines landed in another."],
    ["The Pundit", "Wrong at full volume. You'll go far on television."]],
];

export function verdict(e: Edition, g: GameState): [string, string] {
  const R = e.rounds.length || 1;
  const acc = score(g, e.rounds) / R, bold = g.bets.slice(0, R).reduce((a, b) => a + b, 0) / R;
  return VERDICTS[acc >= 0.8 ? 0 : acc >= 0.4 ? 1 : 2][bold < 1.5 ? 0 : bold < 2.3 ? 1 : 2];
}

export function worstMoment(e: Edition, g: GameState): string {
  const miss = e.rounds.map((_r, i) => i).filter((i) => !isRight(g, e.rounds, i)).sort((a, b) => g.bets[b] - g.bets[a]);
  if (!miss.length) return "No blind spots today. I looked.";
  const i = miss[0], r = e.rounds[i], t = r.options[r.answer], p = r.options[g.picks[i] as number];
  if (!p) return "";
  return `Your worst moment: you read ${t.outlet} and guessed ${the(p.country)}${g.bets[i] === 3 ? ", at triple stakes" : g.bets[i] === 2 ? ", and you were sure" : ""}.`;
}

/** Ed's line on the front page, chosen by how the reader's day is going. */
export function edGreeting(stories: number, played: boolean, streak: number): string {
  if (played && streak > 1) return `${streak} editions in a row. I've started keeping a file on you.`;
  if (played) return "You've done today's game. Now read how the world actually told it.";
  if (stories) return `${stories} stories the world's press couldn't agree on. Read first, or play first. I won't tell.`;
  return "Quiet night on the desk. Nothing new yet.";
}
