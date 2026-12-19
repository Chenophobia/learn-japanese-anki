import type { ReactNode } from "react";
import type { CardBack, CardFront, UnitKind } from "../../shared/cards.ts";
import { toRomaji } from "../../shared/romaji.ts";
import { ReadingLine } from "./ReadingLine.tsx";

const FACE =
  "col-start-1 row-start-1 flex min-h-64 flex-col items-center justify-center gap-6 " +
  "rounded-2xl border border-hairline bg-surface p-6 text-center [backface-visibility:hidden] " +
  "[-webkit-backface-visibility:hidden] sm:min-h-80 sm:p-10";

function FrontFace({ kind, front }: { kind: UnitKind; front: CardFront }) {
  if (kind === "kana" || kind === "kanji") {
    return (
      <div className="text-ink text-8xl leading-none sm:text-9xl">
        {(front as { char: string }).char}
      </div>
    );
  }
  if (kind === "vocab") {
    return (
      <div className="text-ink max-w-full text-5xl leading-tight break-words sm:text-6xl">
        {(front as { word: string }).word}
      </div>
    );
  }
  return (
    <div className="text-ink max-w-md text-3xl leading-snug break-words sm:text-4xl">
      {(front as { pattern: string }).pattern}
    </div>
  );
}

function ReadingWithRomaji({ reading, audio }: { reading: string; audio: ReactNode }) {
  return (
    <>
      <ReadingLine audio={audio}>
        <p className="text-ink-muted text-lg">{reading}</p>
      </ReadingLine>
      <p className="text-ink-muted text-sm break-words" lang="ja-Latn">
        {toRomaji(reading)}
      </p>
    </>
  );
}

function BackFace({ kind, back, audio }: { kind: UnitKind; back: CardBack; audio: ReactNode }) {
  if (kind === "kana") {
    const { romaji, mnemonic } = back as { romaji: string; mnemonic: string };
    return (
      <>
        <ReadingLine audio={audio}>
          <p className="text-ink text-2xl font-semibold">{romaji}</p>
        </ReadingLine>
        <p className="text-ink-muted text-sm break-words">{mnemonic}</p>
      </>
    );
  }
  if (kind === "kanji") {
    const { meaning, reading, example_word } = back as {
      meaning: string;
      reading: string;
      example_word: string;
    };
    return (
      <>
        <p className="text-ink text-2xl font-semibold">{meaning}</p>
        <ReadingWithRomaji reading={reading} audio={audio} />
        <p className="text-ink-muted text-sm break-words">{example_word}</p>
      </>
    );
  }
  if (kind === "vocab") {
    const { reading, meaning, example_sentence } = back as {
      reading: string;
      meaning: string;
      example_sentence: string;
    };
    return (
      <>
        <ReadingWithRomaji reading={reading} audio={audio} />
        <p className="text-ink text-2xl font-semibold">{meaning}</p>
        <p className="text-ink-muted text-sm break-words">{example_sentence}</p>
      </>
    );
  }
  const { meaning, example } = back as { meaning: string; example: string };
  return (
    <>
      <ReadingLine audio={audio}>
        <p className="text-ink text-2xl font-semibold">{meaning}</p>
      </ReadingLine>
      <p className="text-ink-muted text-sm break-words">{example}</p>
    </>
  );
}

export function StudyCard({
  kind,
  front,
  back,
  revealed,
  onReveal,
  audio,
}: {
  kind: UnitKind;
  front: CardFront;
  back: CardBack;
  revealed: boolean;
  onReveal: () => void;
  audio: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Space already reveals globally; this is a pointer-only convenience
    // biome-ignore lint/a11y/useKeyWithClickEvents: Space already reveals globally; this is a pointer-only convenience
    <div
      className={`[perspective:1200px] ${revealed ? "" : "cursor-pointer"}`}
      onClick={() => {
        if (!revealed) onReveal();
      }}
    >
      <div
        className={`grid transition-transform duration-300 ease-out [transform-style:preserve-3d] ${
          revealed ? "[transform:rotateY(180deg)]" : ""
        }`}
      >
        <div className={FACE} inert={revealed} aria-hidden={revealed}>
          <FrontFace kind={kind} front={front} />
        </div>
        <div
          className={`${FACE} [transform:rotateY(180deg)]`}
          inert={!revealed}
          aria-hidden={!revealed}
        >
          <div className="max-w-md space-y-2">
            <BackFace kind={kind} back={back} audio={audio} />
          </div>
        </div>
      </div>
    </div>
  );
}
