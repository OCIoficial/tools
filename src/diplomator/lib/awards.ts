import { isBuiltin, type BuiltinId } from "./templates";

/** Color of each built-in template in the awards table; the ones added later are gray. */
export const BUILTIN_COLORS: Record<BuiltinId, string> = {
  gold: "yellow",
  silver: "gray",
  bronze: "orange",
  honorable: "grape",
  participation: "blue",
};

export const templateColor = (id: string) => (isBuiltin(id) ? BUILTIN_COLORS[id] : "gray");

export interface MedalCounts {
  gold: number;
  silver: number;
  bronze: number;
}

export const DEFAULT_COUNTS: MedalCounts = { gold: 1, silver: 3, bronze: 6 };

/** The template of the person at `rank` (0-based) according to the medal counts only. */
export function templateByRank(rank: number, counts: MedalCounts): BuiltinId {
  let limit = counts.gold;
  if (rank < limit) return "gold";
  limit += counts.silver;
  if (rank < limit) return "silver";
  limit += counts.bronze;
  if (rank < limit) return "bronze";
  return "participation";
}

/**
 * The template of each of `n` people ranked in order. A template chosen by hand wins, unless it
 * no longer exists. The excluded people get none (null) and don't take a medal: the medals go to
 * the next ones.
 */
export function assignTemplates(
  n: number,
  counts: MedalCounts,
  overrides: Record<number, string>,
  exists: (id: string) => boolean,
  excluded: Record<number, true> = {},
): (string | null)[] {
  let position = 0;
  return Array.from({ length: n }, (_, rank) => {
    if (excluded[rank]) return null;
    const byRank = templateByRank(position++, counts);
    const chosen = overrides[rank];
    return chosen !== undefined && exists(chosen) ? chosen : byRank;
  });
}
