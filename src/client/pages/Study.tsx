import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { QueueCounts } from "../../server/queue.ts";
import type { RatingPreview } from "../../server/scheduler.ts";
import type { CardBack, CardFront, UnitKind } from "../../shared/cards.ts";
import { motionDuration } from "../../shared/motion.ts";
import { readAutoPlaySound, writeAutoPlaySound } from "../audio/autoplay-preference.ts";
import { useAudioManifest } from "../audio/manifest.ts";
import { useCardAudio } from "../audio/useCardAudio.ts";
import { AutoPlayToggle } from "../components/AutoPlayToggle.tsx";
import { PlaySoundButton } from "../components/PlaySoundButton.tsx";
import { RollingNumber } from "../components/RollingNumber.tsx";
import { StudyCard } from "../components/StudyCard.tsx";
import { VoiceCredit } from "../components/VoiceCredit.tsx";
import { revalidationFlags } from "../shell/revalidation-flags.ts";
import { navigateOnClick } from "../shell/router.ts";
import { useRevalidate } from "../shell/useRevalidate.ts";

function noop() {}

type StudyItem = {
  cardId: number;
  unitTitle: string;
  unitKind: UnitKind;
  isNew: boolean;
  front: CardFront;
  back: CardBack;
  previews: RatingPreview[];
};

type StudyData = {
  counts: QueueCounts;
  item: StudyItem | null;
  curriculumFinished: boolean;
  laterToday: string | null;
};

const RATING_BG: Record<1 | 2 | 3 | 4, string> = {
  1: "bg-again",
  2: "bg-hard",
  3: "bg-good",
  4: "bg-accent",
};

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

function isActivatableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && ["BUTTON", "A"].includes(el.tagName);
}

function isModifiedOrRepeat(event: KeyboardEvent): boolean {
  return event.metaKey || event.ctrlKey || event.altKey || event.repeat;
}

type SlidePhase = "enter" | "idle" | "leave";
type Slide = { cardId: number; item: StudyItem; revealed: boolean; phase: SlidePhase };

function useCardSlides(item: StudyItem, revealed: boolean): Slide[] {
  const [slides, setSlides] = useState<Slide[]>(() => [
    { cardId: item.cardId, item, revealed, phase: "idle" },
  ]);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    setSlides((prev) => {
      if (prev.some((slide) => slide.cardId === item.cardId)) {
        return prev.map((slide) => (slide.cardId === item.cardId ? { ...slide, item } : slide));
      }

      for (const timer of timers.current) window.clearTimeout(timer);
      timers.current = [];

      const duration = motionDuration(200, prefersReducedMotion());
      if (duration === 0) {
        return [{ cardId: item.cardId, item, revealed: false, phase: "idle" }];
      }

      timers.current.push(
        window.setTimeout(() => {
          setSlides((cur) =>
            cur.map((slide) =>
              slide.cardId === item.cardId ? { ...slide, phase: "idle" } : slide,
            ),
          );
        }, duration),
        window.setTimeout(() => {
          setSlides((cur) => cur.filter((slide) => slide.cardId === item.cardId));
        }, duration * 2),
      );

      return [
        ...prev.map((slide) => ({ ...slide, phase: "leave" as const })),
        { cardId: item.cardId, item, revealed: false, phase: "enter" as const },
      ];
    });
  }, [item]);

  useEffect(() => {
    setSlides((prev) =>
      prev.map((slide) => (slide.cardId === item.cardId ? { ...slide, revealed } : slide)),
    );
  }, [revealed, item.cardId]);

  useEffect(
    () => () => {
      for (const timer of timers.current) window.clearTimeout(timer);
    },
    [],
  );

  return slides;
}

function slideTransform(phase: SlidePhase): string {
  if (phase === "leave") return "translateX(-24px)";
  if (phase === "enter") return "translateX(24px)";
  return "translateX(0)";
}

function CardStack({
  item,
  revealed,
  onReveal,
  audio,
}: {
  item: StudyItem;
  revealed: boolean;
  onReveal: () => void;
  audio: ReactNode;
}) {
  const slides = useCardSlides(item, revealed);
  const duration = motionDuration(200, prefersReducedMotion());

  return (
    <div className="grid">
      {slides.map((slide) => (
        <div
          key={slide.cardId}
          className="col-start-1 row-start-1 transition-[transform,opacity] ease-out"
          style={{
            transitionDuration: `${duration}ms`,
            transitionDelay: slide.phase === "enter" ? `${duration}ms` : "0ms",
            transform: slideTransform(slide.phase),
            opacity: slide.phase === "idle" ? 1 : 0,
          }}
        >
          <StudyCard
            kind={slide.item.unitKind}
            front={slide.item.front}
            back={slide.item.back}
            revealed={slide.revealed}
            onReveal={slide.cardId === item.cardId ? onReveal : noop}
            audio={slide.cardId === item.cardId ? audio : null}
          />
        </div>
      ))}
    </div>
  );
}

function EmptyState({ data }: { data: StudyData }) {
  const nextCardTime = data.laterToday
    ? new Date(data.laterToday).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : null;

  let heading: string;
  let body: string;
  if (data.curriculumFinished) {
    heading = "Every card, learned";
    body =
      "You've worked through the whole curriculum. Reviews will keep resurfacing on schedule — check back as they come due.";
  } else if (nextCardTime) {
    heading = `Next card at ${nextCardTime}`;
    body = `Nothing's due right now and today's new cards are finished, but a card you already studied comes due again at ${nextCardTime}. Check back then.`;
  } else {
    heading = "Done for now";
    body = "Nothing's due and today's new cards are finished. Come back tomorrow for more.";
  }

  return (
    <div className="border-hairline bg-surface flex flex-col items-center gap-3 rounded-2xl border p-10 text-center">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="text-good h-10 w-10"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="m8.5 12.5 2.5 2.5 4.5-5" />
      </svg>
      <p className="text-ink text-xl font-semibold">{heading}</p>
      <p className="text-ink-muted max-w-sm text-sm">{body}</p>
      <a
        href="/"
        onClick={(event) => navigateOnClick(event, "/")}
        className="text-accent focus-visible:ring-accent mt-2 rounded-sm text-sm font-medium underline underline-offset-2 hover:opacity-80 focus-visible:ring-2 focus-visible:outline-none"
      >
        Back to the map
      </a>
    </div>
  );
}

export function Study() {
  const [data, setData] = useState<StudyData | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rateButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const submittingRef = useRef(false);
  const manifest = useAudioManifest();
  const [autoPlaySound, setAutoPlaySound] = useState(() => readAutoPlaySound());
  const cardAudio = useCardAudio(
    manifest,
    data?.item
      ? { unitKind: data.item.unitKind, front: data.item.front, back: data.item.back }
      : null,
  );

  const load = useCallback(() => {
    void fetch("/api/study").then((res) => {
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      void res.json().then((body: StudyData) => setData(body));
    });
  }, []);

  useEffect(load, [load]);
  useRevalidate(load);

  const cardId = data?.item?.cardId;
  // biome-ignore lint/correctness/useExhaustiveDependencies: must re-run only when the card identity changes, not on every data refresh of the same card
  useEffect(() => {
    setRevealed(false);
  }, [cardId]);

  useEffect(() => {
    revalidationFlags.answerRevealed = revealed;
    return () => {
      revalidationFlags.answerRevealed = false;
    };
  }, [revealed]);

  const reveal = useCallback(() => {
    setRevealed(true);
    if (autoPlaySound) cardAudio.play();
  }, [autoPlaySound, cardAudio.play]);

  const toggleAutoPlaySound = useCallback(() => {
    setAutoPlaySound((prev) => {
      const next = !prev;
      writeAutoPlaySound(next);
      return next;
    });
  }, []);

  useEffect(() => {
    function handleSpace(event: KeyboardEvent) {
      if (isActivatableTarget(event.target) || revealed) return;
      event.preventDefault();
      reveal();
    }

    function handleReplayKey(event: KeyboardEvent) {
      if (!revealed) return;
      event.preventDefault();
      cardAudio.play();
    }

    function handleRatingKey(event: KeyboardEvent) {
      if (!revealed || submitting || !/^[1-4]$/.test(event.key)) return;
      event.preventDefault();
      rateButtons.current[Number(event.key) - 1]?.click();
    }

    function onKeydown(event: KeyboardEvent) {
      if (!data?.item || isModifiedOrRepeat(event) || isEditableTarget(event.target)) return;
      if (event.key === " ") handleSpace(event);
      else if (event.key.toLowerCase() === "r") handleReplayKey(event);
      else handleRatingKey(event);
    }

    window.addEventListener("keydown", onKeydown);
    return () => window.removeEventListener("keydown", onKeydown);
  }, [data?.item, revealed, submitting, reveal, cardAudio.play]);

  const rate = useCallback(
    async (item: StudyItem, rating: number) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      setError(null);
      revalidationFlags.ratingInFlight = true;
      try {
        const res = await fetch("/api/study/rate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ cardId: item.cardId, rating }),
        });
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        if (!res.ok) {
          const body: { error: string } = await res.json();
          setError(body.error);
        }
        load();
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
        revalidationFlags.ratingInFlight = false;
      }
    },
    [load],
  );

  if (!data) return <p className="text-ink-muted text-sm">Loading…</p>;

  if (!data.item) return <EmptyState data={data} />;

  const { item } = data;

  return (
    <>
      <p className="text-ink-muted mb-3 flex items-baseline justify-between gap-3 text-sm">
        <span className="flex min-w-0 items-baseline gap-1.5">
          <span className="truncate">{item.unitTitle}</span>
          {item.isNew && (
            <span className="bg-accent/10 text-accent shrink-0 rounded-full px-2 py-0.5 text-xs font-medium">
              New
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
          <RollingNumber value={data.counts.due} /> due ·{" "}
          <RollingNumber value={data.counts.newAvailable} /> new
          <AutoPlayToggle on={autoPlaySound} onToggle={toggleAutoPlaySound} />
        </span>
      </p>

      {error && (
        <p className="mb-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}

      <CardStack
        item={item}
        revealed={revealed}
        onReveal={reveal}
        audio={cardAudio.available ? <PlaySoundButton onPlay={cardAudio.play} /> : null}
      />
      <VoiceCredit voice={manifest?.voice ?? ""} />

      <div className="border-hairline bg-paper sticky bottom-0 -mx-4 mt-6 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6">
        {revealed ? (
          <div className="grid grid-cols-4 gap-2">
            {item.previews.map((preview, i) => (
              <button
                key={preview.rating}
                type="button"
                ref={(el) => {
                  rateButtons.current[i] = el;
                }}
                disabled={submitting}
                onClick={() => void rate(item, preview.rating)}
                className={`text-paper focus-visible:ring-accent focus-visible:ring-offset-paper flex flex-col items-center gap-0.5 rounded-lg py-3 font-semibold transition-[opacity,transform] hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.97] disabled:opacity-60 ${RATING_BG[preview.rating]}`}
              >
                <span className="text-sm sm:text-base">{preview.label}</span>
                <span className="text-xs font-normal opacity-90 sm:text-sm">
                  {preview.interval}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <button
            type="button"
            onClick={reveal}
            className="bg-ink text-paper focus-visible:ring-accent focus-visible:ring-offset-paper w-full rounded-lg py-3.5 text-base font-medium transition-[opacity,transform] hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.97]"
          >
            Show answer
            <span className="ml-1.5 hidden text-sm opacity-70 sm:inline">(space)</span>
          </button>
        )}
      </div>
    </>
  );
}
