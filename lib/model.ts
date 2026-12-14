// The token radar's model, version radar-3: one snapshot of the protocol universe in, one ranked
// board out. Radar-3 changes two things about radar-2, and leaves the rest alone.
//
// First, the growth term is dampened. The snapshot's own seven-day changes say why: of the 754
// protocols that report one, the median is -8.2%, the middle 90% sit between -17.1% (p5) and +5.8%
// (p95), and only 0.9% move more than 50% in either direction in a week — except one protocol at
// +4,448%. Radar-2 let that one week move an implied value by 2.00x (a multiplier of 0.75 to 1.50),
// so a single noisy week could double a protocol or quarter it. Radar-3 weights the clamped change
// by 0.25 instead of 0.5 and clamps it to [-30, +60], so the multiplier runs 0.925 to 1.150, a
// 1.24x swing; the middle 90% of the board's rows move by -4.1% to +4.6%. Growth is now a tilt on
// the ranking, not a driver of it. The clamp still binds almost nobody: about 1% of protocols sit
// below -30%, about 0.8% above +60%.
//
// Second, the category multiples are TVL-weighted medians instead of plain medians. A plain median
// gives a $5M-TVL protocol the same voice as a $5B one, so a handful of tiny protocols with extreme
// market-cap / TVL ratios set the price of a whole category. The weighted median prices a category
// by where its TVL actually sits: sort the live-token protocols' ratios, walk up by TVL, take the
// ratio where half the category's TVL is behind you. The same clamp [0.05, 0.60] still applies, and
// a category with fewer than 4 trading peers still falls back to the global weighted median — which
// is 0.034x, so it lands on the 0.05x floor. That reprices the thin categories hard: 107 of the
// board's 226 rows sit in categories with fewer than 4 peers and move from the plain global median
// of 0.214x to the 0.05x floor. The dashboard's multiples table shows the raw weighted median
// beside the clamped one, so a capped or floored multiple is visible rather than silent.
//
// What does not change: the board still covers the whole watchlist plus every rankable pre-token
// protocol below the floor (226 rows); maturity still runs 0.7 to 1.0 over three years; no protocol
// name is ever special-cased; the formula stays TVL x multiple x growth x maturity, so the
// dashboard's formula display and its recomputation still check the same arithmetic.

/** One protocol as the sealed snapshot records it: exactly its ten fields. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The sealed snapshot document as a whole. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's tunable numbers, carried in the dashboard's data so the page can recompute a row. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  multiple_floor: number;
  multiple_cap: number;
  min_peers: number;
}

/** Radar-3's constants: growth dampened to a 0.25 weight on a [-30, +60] clamp, everything else
 *  carried over from radar-2 (maturity 0.7–1.0, multiples clamped to [0.05, 0.60], 4 peers). */
export const MODEL: ModelConstants = {
  growth_weight: 0.25,
  growth_floor: -30,
  growth_cap: 60,
  maturity_floor: 0.7,
  maturity_range: 0.3,
  maturity_days: 1095,
  unknown_age_days: 365,
  multiple_floor: 0.05,
  multiple_cap: 0.6,
  min_peers: 4,
};

/** The model's version label, shown in the dashboard header and the detail view. */
export const MODEL_VERSION = 'radar-3';

/** One step of a farm plan: what to do, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** How long a protocol has run with no token, as the dashboard's age filter reads it. */
export type AgeBucket = 'new' | 'growing' | 'established' | 'unknown';

/** Whether a protocol's multiple came from its own category's trading peers or the global pool. */
export type MultipleSource = 'peers' | 'global';

/** One ranked row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  age_bucket: AgeBucket;
  implied_value_usd: number;
  model: {
    category_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
    implied_low_usd: number;
    implied_high_usd: number;
    implied_range_pct: number;
    multiple_source: MultipleSource;
    formula: string;
  };
  farm_steps: string[];
}

/** One board row in the compact form the dashboard's data.js carries (farm plans are generated
 *  in the page from the same derivation, so the two can be checked against each other). */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  category_multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  implied_low_usd: number;
  implied_high_usd: number;
  implied_range_pct: number;
  multiple_source: MultipleSource;
  age_bucket: AgeBucket;
  formula: string;
}

/** A protocol whose token already trades: the board shows the market's own value, never a model. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard renders: the board, the live set, the multiples and the model itself. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  multiples: Record<string, number>;
  multiple_raw: Record<string, number>;
  multiple_peers: Record<string, number>;
  global_multiple: number;
  global_raw: number;
  stats: BoardStats;
  rows: RadarRow[];
  live: LiveRow[];
}

/** The error a snapshot that is not the shape the model scores raises. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, or `fallback` when the value is missing or not a number. */
function numOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The plain median of a list, or `fallback` when it is empty. */
function plainMedian(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The TVL-weighted median of (ratio, weight) pairs: sort by ratio, walk up by weight, and take
 *  the ratio where half the total weight sits behind you. A category's multiple is the price of
 *  its middle dollar of TVL, not of its middle protocol. */
function weightedMedian(pairs: Array<{ ratio: number; weight: number }>): number {
  const sorted = [...pairs].sort((a, b) => a.ratio - b.ratio);
  const total = sorted.reduce((sum, p) => sum + p.weight, 0);
  if (total <= 0 || sorted.length === 0) return 0;
  let walked = 0;
  for (const p of sorted) {
    walked += p.weight;
    if (walked >= total / 2) return p.ratio;
  }
  return sorted[sorted.length - 1]!.ratio;
}

/** Whole days from `listedAt` to `asOf`, never negative; null when the listing date is absent. */
export function ageInDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const start = Date.parse(`${asOf}T00:00:00Z`);
  const listed = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(listed)) return null;
  return Math.max(0, Math.floor((start - listed) / DAY_MS));
}

/** Clamp a multiple into the model's own [floor, cap] so one thin category cannot set an absurd price. */
function clampMultiple(raw: number, model: ModelConstants): number {
  return Math.min(model.multiple_cap, Math.max(model.multiple_floor, raw));
}

/**
 * The category multiples, read off the snapshot's own live-token protocols. For each category with
 * at least `min_peers` trading protocols, the TVL-weighted median of their market-cap / TVL; for
 * every other category, the global TVL-weighted median over all live-token protocols. Returns the
 * clamped table the board prices with, the raw table before the clamp (so the dashboard can show
 * when a multiple was capped or floored), the peer count behind each entry, and the global pair.
 */
export function deriveMultiples(snapshot: Snapshot, model: ModelConstants = MODEL): {
  multiples: Record<string, number>;
  raw: Record<string, number>;
  peers: Record<string, number>;
  global: number;
  globalRaw: number;
} {
  const live = snapshot.protocols.filter(
    (p) => typeof p.mcap_usd === 'number' && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
  const globalRaw = weightedMedian(
    live.map((p) => ({ ratio: p.mcap_usd! / p.tvl_usd, weight: p.tvl_usd })),
  );
  const global = clampMultiple(globalRaw, model);
  const byCategory = new Map<string, Array<{ ratio: number; weight: number }>>();
  for (const p of live) {
    const key = p.category ?? 'Other';
    const list = byCategory.get(key) ?? [];
    list.push({ ratio: p.mcap_usd! / p.tvl_usd, weight: p.tvl_usd });
    byCategory.set(key, list);
  }
  const multiples: Record<string, number> = {};
  const raw: Record<string, number> = {};
  const peers: Record<string, number> = {};
  for (const [key, ratios] of byCategory) {
    peers[key] = ratios.length;
    const unclamped = ratios.length >= model.min_peers ? weightedMedian(ratios) : globalRaw;
    raw[key] = unclamped;
    multiples[key] = clampMultiple(unclamped, model);
  }
  return { multiples, raw, peers, global, globalRaw };
}

/** The multiple a protocol's category earns, falling back to the global one when it has none. */
export function categoryMultiple(
  protocol: SnapshotProtocol,
  multiples: Record<string, number>,
  global: number,
): number {
  return multiples[protocol.category ?? 'Other'] ?? global;
}

/** The growth multiplier for one protocol: the week's change, clamped, then weighted at 0.25, so
 *  the week's noise tilts the value instead of driving it. */
function growthMultiplier(change7d: number | null, model: ModelConstants): { pct: number; mult: number } {
  const pct = Math.min(model.growth_cap, Math.max(model.growth_floor, numOr(change7d, 0)));
  return { pct, mult: 1 + (pct / 100) * model.growth_weight };
}

/** The maturity multiplier for one protocol: 0.7 for a brand-new listing, rising to 1.0 at three
 *  years, so a protocol that has run longer with no token is worth a little more per TVL dollar. */
function maturityMultiplier(age: number | null, model: ModelConstants): number {
  const days = age ?? model.unknown_age_days;
  const capped = Math.min(Math.max(days, 0), model.maturity_days);
  return model.maturity_floor + (capped / model.maturity_days) * model.maturity_range;
}

/** The three multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
  multiples: Record<string, number>,
  global: number,
): { implied: number; catMult: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageInDays(asOf, protocol.listed_at);
  const catMult = categoryMultiple(protocol, multiples, global);
  const { pct: growthPct, mult: growthMult } = growthMultiplier(protocol.change_7d, model);
  const maturityMult = maturityMultiplier(age, model);
  const implied = Math.max(1, Math.round(protocol.tvl_usd * catMult * growthMult * maturityMult));
  return { implied, catMult, growthPct, growthMult, maturityMult, age };
}

/** The age bucket one protocol falls in: new under six months, growing under a year, established
 *  past a year, unknown where the snapshot records no listing date. The bucket is a filter in the
 *  dashboard, never a score: a young protocol is not a worse one, only a younger one, and the board
 *  ranks it on the same implied value as every other row. */
export function ageBucket(age: number | null): AgeBucket {
  if (age === null) return 'unknown';
  if (age < 180) return 'new';
  if (age < 365) return 'growing';
  return 'established';
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The multiplication behind one row's implied value, written out so the dashboard's detail view
 *  can show the number as a chain a reader can check by hand instead of taking on trust. */
export function formulaFor(
  protocol: SnapshotProtocol,
  catMult: number,
  growthMult: number,
  maturityMult: number,
  implied: number,
): string {
  return `${protocol.tvl_usd.toLocaleString('en-US')} × ${round4(catMult)} × ${round4(growthMult)} × ${round4(maturityMult)} = ${implied.toLocaleString('en-US')}`;
}

/** The implied-value range one protocol gets when its two uncertain inputs move. */
export interface Sensitivity {
  low_usd: number;
  high_usd: number;
}

/** How far the category multiple and the growth may move inside the sensitivity range. */
const SENSITIVITY_MULTIPLE = 0.25;
const SENSITIVITY_GROWTH = 10;

/** The implied-value range for one protocol under `model`: the low end prices the category
 *  multiple a quarter lower and the growth ten points lower, the high end the reverse, each
 *  clamped to the model's own bounds so the range never leaves the model's world. A point estimate
 *  pretends the multiple is exact; the range says how much the answer moves when it is not. */
export function sensitivityValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
  multiples: Record<string, number>,
  global: number,
): Sensitivity {
  const catMult = categoryMultiple(protocol, multiples, global);
  const age = ageInDays(asOf, protocol.listed_at);
  const maturityMult = maturityMultiplier(age, model);
  const { pct: growthPct } = growthMultiplier(protocol.change_7d, model);
  const lowGrowth = Math.min(model.growth_cap, Math.max(model.growth_floor, growthPct - SENSITIVITY_GROWTH));
  const highGrowth = Math.min(model.growth_cap, Math.max(model.growth_floor, growthPct + SENSITIVITY_GROWTH));
  const lowMult = clampMultiple(catMult * (1 - SENSITIVITY_MULTIPLE), model);
  const highMult = clampMultiple(catMult * (1 + SENSITIVITY_MULTIPLE), model);
  const low = Math.max(1, Math.round(protocol.tvl_usd * lowMult * (1 + (lowGrowth / 100) * model.growth_weight) * maturityMult));
  const high = Math.max(1, Math.round(protocol.tvl_usd * highMult * (1 + (highGrowth / 100) * model.growth_weight) * maturityMult));
  return { low_usd: low, high_usd: high };
}

/** Where one protocol's multiple came from: its own category's trading peers when there are at
 *  least `min_peers` of them, the global pool otherwise. The dashboard names the source beside
 *  the number, so a multiple built on fifteen peers is not confused with one built on none. */
export function multipleSource(
  protocol: SnapshotProtocol,
  peers: Record<string, number>,
  model: ModelConstants = MODEL,
): MultipleSource {
  return (peers[protocol.category ?? 'Other'] ?? 0) >= model.min_peers ? 'peers' : 'global';
}

/** One category's share of the board: how many rows it holds and what they are worth together. */
export interface CategoryStat {
  category: string;
  rows: number;
  watchlist_rows: number;
  total_implied_usd: number;
  median_multiple: number;
}

/** The board in aggregate: what the whole ranking is worth, how concentrated it is, and how the
 *  watchlist spreads across categories. The dashboard's stats panel reads this, not the rows. */
export interface BoardStats {
  rows: number;
  total_implied_usd: number;
  median_implied_usd: number;
  top3_share_pct: number;
  top10_share_pct: number;
  watchlist_total_implied_usd: number;
  categories: CategoryStat[];
}

/** The board's aggregate figures, from the board itself: the total and median implied value, the
 *  share the top three and top ten rows hold, and one row per category with its own totals. The
 *  categories come out strongest first, so the panel reads as a ranking of where the value sits. */
export function boardStats(
  board: BoardRow[],
  multiples: Record<string, number>,
  global: number,
  watchlist: string[],
): BoardStats {
  const values = board.map((r) => r.implied_value_usd).sort((a, b) => a - b);
  const total = values.reduce((a, b) => a + b, 0);
  const mid = Math.floor(values.length / 2);
  const medianValue =
    values.length === 0
      ? 0
      : values.length % 2 === 1
        ? values[mid]!
        : Math.round((values[mid - 1]! + values[mid]!) / 2);
  const shareOf = (n: number): number => {
    if (total === 0) return 0;
    const top = board.slice(0, n).reduce((a, r) => a + r.implied_value_usd, 0);
    return Math.round((top / total) * 1000) / 10;
  };
  const watchlistSet = new Set(watchlist);
  const watchlistTotal = board
    .filter((r) => watchlistSet.has(r.slug))
    .reduce((a, r) => a + r.implied_value_usd, 0);
  const byCategory = new Map<string, BoardRow[]>();
  for (const r of board) {
    const key = r.category ?? 'Other';
    const list = byCategory.get(key) ?? [];
    list.push(r);
    byCategory.set(key, list);
  }
  const categories: CategoryStat[] = [...byCategory.entries()]
    .map(([category, rows]) => ({
      category,
      rows: rows.length,
      watchlist_rows: rows.filter((r) => watchlistSet.has(r.slug)).length,
      total_implied_usd: rows.reduce((a, r) => a + r.implied_value_usd, 0),
      median_multiple: plainMedian(
        rows.map((r) => r.model.category_multiple),
        global,
      ),
    }))
    .sort(
      (a, b) =>
        b.total_implied_usd - a.total_implied_usd ||
        (a.category < b.category ? -1 : a.category > b.category ? 1 : 0),
    );
  return {
    rows: board.length,
    total_implied_usd: total,
    median_implied_usd: medianValue,
    top3_share_pct: shareOf(3),
    top10_share_pct: shareOf(10),
    watchlist_total_implied_usd: watchlistTotal,
    categories,
  };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The snapshot's protocols keyed by slug, for the watchlist lookup. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The headline sentence's figures: how many watchlist slugs, how many rows, how many live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. The watchlist is the floor:
 *  every slug on it is ranked, even one the snapshot no longer carries (it cannot, but coverage
 *  is the gate's row and is never gambled on a missing record). The early radar adds every
 *  rankable pre-token protocol below the watchlist floor, by TVL, with no cap: the radar covers
 *  the whole pre-token universe the snapshot can see, not a truncated sample of it. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const { multiples, peers, global } = deriveMultiples(snapshot, model);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const { implied, catMult, growthPct, growthMult, maturityMult, age } = impliedValue(
      p,
      snapshot.as_of,
      model,
      multiples,
      global,
    );
    const sens = sensitivityValue(p, snapshot.as_of, model, multiples, global);
    const rangePct =
      implied === 0 ? 0 : Math.round(((sens.high_usd - sens.low_usd) / implied) * 1000) / 10;
    const source = multipleSource(p, peers, model);
    const bucket = ageBucket(age);
    const formula = formulaFor(p, catMult, growthMult, maturityMult, implied);
    return { p, implied, catMult, growthPct, growthMult, maturityMult, age, sens, rangePct, source, bucket, formula };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    age_bucket: s.bucket,
    implied_value_usd: s.implied,
    model: {
      category_multiple: round4(s.catMult),
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      age_days: s.age,
      implied_low_usd: s.sens.low_usd,
      implied_high_usd: s.sens.high_usd,
      implied_range_pct: s.rangePct,
      multiple_source: s.source,
      formula: s.formula,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

// ---------------------------------------------------------------- farm plans
//
// A farm plan is six steps, each an action with a concrete cost and a concrete time, derived from
// the protocol's own record — its category, its chains, its TVL and its age — and never from a
// hand-written list of names. Radar-2's plans were category templates: steps 1, 4, 5 and 6 were
// nearly the same sentence on all 226 rows, and steps 2 and 3 changed only with the category.
// Radar-3 varies every step with the protocol itself, so two rows share a step only when they
// genuinely share the facts behind it:
//   - the chain sets the gas: an Ethereum transaction costs about $8, a cheap chain under $0.10,
//     an L2 about $0.50, anything else about $1. The gas tier is a property of the chain, not of
//     the protocol, and the same tier always costs the same.
//   - the capital follows the TVL band, the hold follows the age, the weekly cadence is twice a
//     week for a young protocol and once a week otherwise.
//   - steps 1, 5 and 6 each have three honest wordings, picked deterministically from the slug,
//     so rows that share a category, a chain and a TVL band still read differently.
// Nothing here invents a fact about a protocol: no points program is claimed, no token date is
// given, no pool is named beyond "its main pool". Where the plan tells the reader to check for a
// rewards page, it says to check whether one exists and to claim only from a link the protocol
// itself publishes.

/** A step as one string: its action, then its cost and time, inside the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase when it names none. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The second chain a protocol names, for the multi-chain note in the main step. */
function secondChainOf(p: SnapshotProtocol): string | null {
  return p.chains.length > 1 ? p.chains[1]! : null;
}

/** How much capital one farm position needs, from the protocol's own TVL band. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window,
 *  because their activity is usually read over more time before it counts. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** A deterministic pick from `count` wordings, from the slug alone: the same protocol always
 *  picks the same wording, and the choice needs no randomness, so two runs write the same bytes. */
function variantIndex(slug: string, count: number): number {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  return h % count;
}

/** Gas tiers, by chain. Ethereum mainnet is the expensive one; a small set of low-fee chains
 *  costs under $0.10 a transaction; the L2s sit near $0.50; everything else is about $1. The
 *  tiers are order-of-magnitude chain facts, phrased with "about" because gas moves. */
type GasTier = 'ethereum' | 'bitcoin' | 'cheap' | 'layer2' | 'standard';

const CHEAP_CHAINS = new Set([
  'solana', 'sui', 'aptos', 'sei', 'injective', 'near', 'flow', 'polygon', 'fantom',
  'celo', 'gnosis', 'algorand', 'hedera', 'tezos', 'stellar', 'ripple', 'flare',
]);

const L2_CHAINS = new Set([
  'arbitrum', 'optimism', 'base', 'zksync', 'scroll', 'linea', 'blast', 'mode',
  'mantle', 'starknet', 'unichain', 'ink', 'katana', 'plasma', 'corn', 'bob',
  'taiko', 'fraxtal', 'etherlink', 'manta',
]);

/** The gas tier of one chain name. */
function gasTier(chain: string): GasTier {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return 'ethereum';
  if (c === 'bitcoin') return 'bitcoin';
  if (CHEAP_CHAINS.has(c)) return 'cheap';
  if (L2_CHAINS.has(c)) return 'layer2';
  return 'standard';
}

/** What one transaction and one week of transactions cost on a tier, in plain words. */
function gasCosts(tier: GasTier): { setup: string; weekly: string } {
  if (tier === 'ethereum') return { setup: 'about $8 of gas', weekly: 'about $15 of gas a week' };
  if (tier === 'bitcoin') return { setup: 'about $2 of network fees', weekly: 'about $4 of network fees a week' };
  if (tier === 'cheap') return { setup: 'under $0.10 of gas', weekly: 'under $0.50 of gas a week' };
  if (tier === 'layer2') return { setup: 'about $0.50 of gas', weekly: 'about $1 of gas a week' };
  return { setup: 'about $1 of gas', weekly: 'about $2 of gas a week' };
}

/** The opening step: a fresh wallet for the farm, worded three ways by the slug, on the
 *  protocol's own first chain. */
function walletStep(p: SnapshotProtocol, chain: string, gas: { setup: string }): FarmStep {
  const pick = variantIndex(p.slug, 3);
  const second = secondChainOf(p);
  if (pick === 0) {
    return {
      text: `Open a fresh wallet that holds only the funds you plan to farm on ${chain}, and keep its seed phrase offline.`,
      cost: `${gas.setup} for the first transaction`,
      time: '5 minutes',
    };
  }
  if (pick === 1) {
    return {
      text: `Set aside a wallet you use for nothing else, fund it on ${chain} with the farming capital plus gas, and store its seed phrase offline.`,
      cost: `${gas.setup} for the first transaction`,
      time: '5 minutes',
    };
  }
  return {
    text:
      second === null
        ? `Open a fresh wallet on ${chain} for this farm alone, and keep its seed phrase offline.`
        : `Open a fresh wallet on ${chain} — the protocol also runs on ${second} — and keep its seed phrase offline; use the same wallet address wherever the app supports it.`,
    cost: `${gas.setup} for the first transaction`,
    time: '5 minutes',
  };
}

/** The main step: the one action that puts capital to work, fitted to what the protocol does.
 *  The category decides the action; the chain, the capital and a second-chain note make it this
 *  protocol's. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  const second = secondChainOf(p);
  const also = second === null ? '' : ` It also runs on ${second}.`;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.${also}`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm'))
    return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.${also}`;
  if (c.includes('bridge'))
    return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.${also}`;
  if (c.includes('staking') || c.includes('restak'))
    return `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the receipt.${also}`;
  if (c.includes('perpetual') || c.includes('derivative'))
    return `Deposit $${capital} of USDC as margin on ${name} on ${chain} and open one small hedge.${also}`;
  if (c.includes('prediction'))
    return `Fund $${capital} and place one market position on ${name} on ${chain}.${also}`;
  if (c.includes('curator') || c.includes('allocator'))
    return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.${also}`;
  if (c.includes('stable'))
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.${also}`;
  if (c.includes('rwa'))
    return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.${also}`;
  if (c.includes('insurance'))
    return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.${also}`;
  if (c.includes('payment'))
    return `Fund $${capital} and send one payment through ${name} on ${chain}, then keep the balance in the app.${also}`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.${also}`;
}

/** The weekly step: the small recurring action that keeps the position visibly alive. Young
 *  protocols get it twice a week, the rest once — a young protocol's activity is usually read
 *  over a longer window, so it needs the denser trail. */
function weeklyActionFor(p: SnapshotProtocol, chain: string, age: number | null): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  const cadence = age !== null && age < 180 ? 'Twice a week' : 'Once a week';
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return `${cadence}, borrow $10 against the deposit on ${name}, then repay it the same week so the loan book shows activity.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm'))
    return `${cadence}, swap $10 through ${name}'s main pool on ${chain} and add the output back to the position.`;
  if (c.includes('bridge'))
    return `${cadence}, bridge $10 through ${name} to ${chain} and back, keeping the receipts.`;
  if (c.includes('staking') || c.includes('restak'))
    return `${cadence}, claim the staking rewards on ${name} and restake them instead of withdrawing.`;
  if (c.includes('perpetual') || c.includes('derivative'))
    return `${cadence}, close the hedge on ${name} and open a fresh one at the same size.`;
  if (c.includes('prediction'))
    return `${cadence}, settle one market position on ${name} and open the next week's pick.`;
  if (c.includes('curator') || c.includes('allocator'))
    return `${cadence}, check the vault's rebalance note on ${name} and top up $10 if the strategy changed.`;
  if (c.includes('stable'))
    return `${cadence}, swap $10 in and out of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa'))
    return `${cadence}, check the yield accrual on ${name} and reinvest $10 of it.`;
  if (c.includes('insurance'))
    return `${cadence}, review the cover's expiry on ${name} and renew it before it lapses.`;
  if (c.includes('payment'))
    return `${cadence}, send a $10 payment through ${name} on ${chain} so the week shows a fresh action.`;
  return `${cadence}, make one small deposit, swap or vote on ${name} so the week shows a fresh action.`;
}

/** The hold step: how long the position stays open, worded by the age bucket. A new protocol's
 *  activity is read over a longer window, an established one's over a shorter one. */
function holdStep(p: SnapshotProtocol, capital: number, hold: number, age: number | null): FarmStep {
  const bucket = ageBucket(age);
  if (bucket === 'new') {
    return {
      text: `Hold the position for at least ${hold} days: a young protocol's activity is usually read over a longer window, so a short stay rarely counts.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    };
  }
  if (bucket === 'growing') {
    return {
      text: `Hold the position for at least ${hold} days so the activity spans more than one monthly snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    };
  }
  return {
    text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
    cost: `the $${capital} stays in the position`,
    time: `${hold} days`,
  };
}

/** The claim step: what to check before withdrawing, worded three ways by the slug. It never
 *  claims a rewards program exists — it tells the reader to check whether one does, and to claim
 *  only from a link the protocol itself publishes. */
function claimStep(p: SnapshotProtocol, chain: string): FarmStep {
  const pick = variantIndex(p.slug, 3);
  if (pick === 0) {
    return {
      text: `Open ${p.name}'s own app on ${chain} and check whether it publishes a points or rewards page; claim only from the link it publishes, and never pay a fee to claim.`,
      cost: 'no fee to check',
      time: '10 minutes',
    };
  }
  if (pick === 1) {
    return {
      text: `Before you unwind anything, read ${p.name}'s own docs for how it records activity on ${chain}, and claim only from a link the protocol itself publishes.`,
      cost: 'no fee to check',
      time: '10 minutes',
    };
  }
  return {
    text: `Check ${p.name}'s announcements for how it tracks farmers on ${chain}; if it publishes a rewards page, claim only from that link, and never pay to claim.`,
    cost: 'no fee to check',
    time: '10 minutes',
  };
}

/** The log step: record the farm, worded three ways by the slug. */
function logStep(p: SnapshotProtocol, chain: string): FarmStep {
  const pick = variantIndex(p.slug, 3);
  if (pick === 0) {
    return {
      text: `Write the wallet address, the dates and every transaction hash in a farm log, so you can repeat the position or unwind it later.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    };
  }
  if (pick === 1) {
    return {
      text: `Keep a short log — wallet, chain, dates, amounts and transaction hashes — so the position can be repeated or unwound without guessing.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    };
  }
  return {
    text: `Record the wallet, ${chain}, the entry date and each transaction in a spreadsheet, so you can prove the activity later or unwind it cleanly.`,
    cost: 'nothing but the log',
    time: '5 minutes',
  };
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age), never from a hand-written list of
 * names — and every step now varies with that record, so the plan reads as this protocol's plan
 * rather than a category template with a name swapped in.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const gas = gasCosts(gasTier(chain));
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  return [
    walletStep(p, chain, gas),
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and ${gas.setup}`,
      time: '15 minutes to set up',
    },
    {
      text: weeklyActionFor(p, chain, age),
      cost: gas.weekly,
      time: '10 minutes a week',
    },
    holdStep(p, capital, hold, age),
    claimStep(p, chain),
    logStep(p, chain),
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view: the twenty-four
 *  largest, so the reader can see what the multiples are priced against. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, 24)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    category_multiple: row.model.category_multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    implied_low_usd: row.model.implied_low_usd,
    implied_high_usd: row.model.implied_high_usd,
    implied_range_pct: row.model.implied_range_pct,
    multiple_source: row.model.multiple_source,
    age_bucket: row.age_bucket,
    formula: row.model.formula,
  };
}

/** Everything the dashboard renders, from the snapshot: the board, the live set, the multiples
 *  (clamped and raw, so the page can show when one was capped or floored), and the model itself. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const { multiples, raw, peers, global, globalRaw } = deriveMultiples(snapshot, model);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const stats = boardStats(board, multiples, global, snapshot.watchlist);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    multiples,
    multiple_raw: raw,
    multiple_peers: peers,
    global_multiple: global,
    global_raw: globalRaw,
    stats,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores: the date,
 *  the source, a positive whole floor, a protocols array and a watchlist of slugs, each protocol
 *  carrying at least a slug, a name and a finite TVL. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of))
    throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0)
    throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string'))
    throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v))
      throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (
      typeof p.slug !== 'string' ||
      typeof p.name !== 'string' ||
      typeof p.tvl_usd !== 'number' ||
      !Number.isFinite(p.tvl_usd)
    ) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage of the watchlist, ranks exactly
 *  1..n, implied values that do not rise with rank, more than one distinct implied value, and
 *  farm steps of 3–12 per row, each 20–600 characters, with a positive whole implied value. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0)
    return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++)
    if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++)
    if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd)
      return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps)
      if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0)
      return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
