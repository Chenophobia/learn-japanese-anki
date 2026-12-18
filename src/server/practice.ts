import { and, eq, sql } from "drizzle-orm";
import { PRACTICE_KINDS, type PracticeKind, type UnitKind } from "../shared/cards.ts";
import type { Db } from "./db/connect.ts";
import { cards, units, userCards } from "./db/schema.ts";

export function parsePracticeKind(raw: string | null): PracticeKind {
  return raw !== null && (PRACTICE_KINDS as readonly string[]).includes(raw)
    ? (raw as PracticeKind)
    : "all";
}

type PracticeCard = {
  cardId: number;
  unitKind: UnitKind;
  frontJson: string;
  backJson: string;
};

export function practiceCards(db: Db, userId: number, kind: PracticeKind): PracticeCard[] {
  const conditions = [eq(userCards.userId, userId)];
  if (kind !== "all") conditions.push(eq(units.kind, kind));

  return db
    .select({
      cardId: cards.id,
      unitKind: units.kind,
      frontJson: cards.frontJson,
      backJson: cards.backJson,
    })
    .from(userCards)
    .innerJoin(cards, eq(cards.id, userCards.cardId))
    .innerJoin(units, eq(units.id, cards.unitId))
    .where(and(...conditions))
    .orderBy(cards.id)
    .all()
    .map((row) => ({ ...row, unitKind: row.unitKind as UnitKind }));
}

export function practiceCounts(db: Db, userId: number): Record<UnitKind, number> {
  const rows = db
    .select({ kind: units.kind, n: sql<number>`count(*)` })
    .from(userCards)
    .innerJoin(cards, eq(cards.id, userCards.cardId))
    .innerJoin(units, eq(units.id, cards.unitId))
    .where(eq(userCards.userId, userId))
    .groupBy(units.kind)
    .all();

  const counts: Record<UnitKind, number> = { kana: 0, kanji: 0, vocab: 0, grammar: 0 };
  for (const row of rows) counts[row.kind as UnitKind] = row.n;
  return counts;
}
