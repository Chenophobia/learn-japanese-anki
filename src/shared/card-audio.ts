import type {
  CardBack,
  CardFront,
  GrammarBack,
  KanaFront,
  KanjiBack,
  UnitKind,
  VocabFront,
} from "./cards.ts";

export type AudioManifest = { voice: string; recordings: Record<string, string> };

function japaneseOnly(text: string): string {
  const parenIndex = text.indexOf("(");
  return (parenIndex === -1 ? text : text.slice(0, parenIndex)).trim();
}

export function recordingText(kind: UnitKind, front: CardFront, back: CardBack): string {
  if (kind === "kana") return (front as KanaFront).char;
  if (kind === "vocab") return (front as VocabFront).word;
  if (kind === "kanji") return japaneseOnly((back as KanjiBack).example_word);
  return japaneseOnly((back as GrammarBack).example);
}

export function recordingUrl(manifest: AudioManifest, text: string): string | null {
  const file = manifest.recordings[text];
  return file ? `/audio/${file}` : null;
}
