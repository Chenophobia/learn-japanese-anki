import type { SeedChapter } from "../../src/server/seed/types.ts";
import { recordingText } from "../../src/shared/card-audio.ts";
import type { UnitKind, VocabBack } from "../../src/shared/cards.ts";

export type CardText = { kind: UnitKind; text: string; reading: string | null };

export function collectCardTexts(chapters: SeedChapter[]): CardText[] {
  const pairs = chapters.flatMap((chapter) =>
    chapter.units.flatMap((unit) => unit.cards.map((card) => ({ unit, card }))),
  );
  const seen = new Set<string>();
  const out: CardText[] = [];
  for (const { unit, card } of pairs) {
    const text = recordingText(unit.kind, card.front, card.back);
    if (seen.has(text)) continue;
    seen.add(text);
    const reading = unit.kind === "vocab" ? (card.back as VocabBack).reading : null;
    out.push({ kind: unit.kind, text, reading });
  }
  return out;
}
