import { type ReactNode, useEffect, useRef, useState } from "react";
import type { CardBack, CardFront, UnitKind } from "../../shared/cards.ts";
import { motionDuration } from "../../shared/motion.ts";
import { StudyCard } from "./StudyCard.tsx";

type CardStackItem = {
  cardId: number;
  unitKind: UnitKind;
  front: CardFront;
  back: CardBack;
};

function noop() {}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type SlidePhase = "enter" | "idle" | "leave";
type Slide<Item> = { cardId: number; item: Item; revealed: boolean; phase: SlidePhase };

function useCardSlides<Item extends CardStackItem>(item: Item, revealed: boolean): Slide<Item>[] {
  const [slides, setSlides] = useState<Slide<Item>[]>(() => [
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

export function CardStack<Item extends CardStackItem>({
  item,
  revealed,
  onReveal,
  audio,
}: {
  item: Item;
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
