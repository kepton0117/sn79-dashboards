"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MinerScore, RanksResponse } from "@/lib/types";

const DEFAULT_COLDKEY =
  "5HZ6SkYNHhWBC4Dqpf2LqcCeZs9e3eupEH7ZDgFeZEfqi3bz";

type NumericField =
  | "rank"
  | "medianKappa3"
  | "activity"
  | "kappa3"
  | "penalty"
  | "score";

type MinerDeltas = Partial<Record<NumericField, number>>;

type DeltaMaps = {
  myMiners: Map<number, MinerDeltas>;
  topMiners: Map<number, MinerDeltas>;
};

const NUMERIC_FIELDS: NumericField[] = [
  "rank",
  "medianKappa3",
  "activity",
  "kappa3",
  "penalty",
  "score",
];

/** Fields where a lower value is an improvement. */
const LOWER_IS_BETTER = new Set<NumericField>(["rank", "penalty"]);

function formatNumber(value: number | null | undefined, digits = 6): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  return value.toLocaleString(undefined, {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  });
}

function formatDelta(delta: number, digits = 6): string {
  const abs = Math.abs(delta);
  const formatted = abs.toLocaleString(undefined, {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  });
  return `${delta > 0 ? "+" : "−"}${formatted}`;
}

function shortKey(key?: string): string {
  if (!key) return "—";
  if (key.length <= 12) return key;
  return `${key.slice(0, 6)}…${key.slice(-4)}`;
}

function fieldDigits(field: NumericField): number {
  if (field === "rank") return 0;
  if (field === "activity" || field === "penalty" || field === "score") return 4;
  return 6;
}

function computeDeltas(
  previous: MinerScore[] | undefined,
  next: MinerScore[],
): Map<number, MinerDeltas> {
  const map = new Map<number, MinerDeltas>();
  if (!previous?.length) return map;

  const prevByUid = new Map(previous.map((m) => [m.uid, m]));
  for (const row of next) {
    const old = prevByUid.get(row.uid);
    if (!old) continue;

    const deltas: MinerDeltas = {};
    for (const field of NUMERIC_FIELDS) {
      const before = old[field];
      const after = row[field];
      if (
        before === null ||
        before === undefined ||
        after === null ||
        after === undefined ||
        Number.isNaN(before) ||
        Number.isNaN(after)
      ) {
        continue;
      }
      const delta = after - before;
      if (Math.abs(delta) < 1e-12) continue;
      deltas[field] = delta;
    }

    if (Object.keys(deltas).length > 0) {
      map.set(row.uid, deltas);
    }
  }
  return map;
}

function countChangedMiners(deltas: DeltaMaps): number {
  const uids = new Set<number>([
    ...deltas.myMiners.keys(),
    ...deltas.topMiners.keys(),
  ]);
  return uids.size;
}

function DeltaBadge({
  field,
  delta,
}: {
  field: NumericField;
  delta: number | undefined;
}) {
  if (delta === undefined || delta === 0) return null;

  const improved = LOWER_IS_BETTER.has(field) ? delta < 0 : delta > 0;
  return (
    <span
      className={`ml-1 text-[11px] font-medium tabular-nums ${
        improved ? "text-emerald-700" : "text-rose-700"
      }`}
      title={`Change since last refresh: ${formatDelta(delta, fieldDigits(field))}`}
    >
      ({formatDelta(delta, fieldDigits(field))})
    </span>
  );
}

function ValueWithDelta({
  value,
  field,
  delta,
  digits,
  strong,
}: {
  value: number | null | undefined;
  field: NumericField;
  delta?: number;
  digits?: number;
  strong?: boolean;
}) {
  return (
    <span className={`tabular-nums ${strong ? "font-medium" : ""}`}>
      <span className={strong ? "font-semibold" : undefined}>
        {formatNumber(value, digits ?? fieldDigits(field))}
      </span>
      <DeltaBadge field={field} delta={delta} />
    </span>
  );
}

type SortKey =
  | "rank"
  | "uid"
  | "hotkey"
  | "medianKappa3"
  | "activity"
  | "kappa3"
  | "penalty"
  | "score";

type SortDir = "asc" | "desc";

function compareNullable(
  a: number | string | null | undefined,
  b: number | string | null | undefined,
  dir: SortDir,
): number {
  const aMissing = a === null || a === undefined || a === "";
  const bMissing = b === null || b === undefined || b === "";
  if (aMissing && bMissing) return 0;
  if (aMissing) return 1;
  if (bMissing) return -1;

  let result = 0;
  if (typeof a === "number" && typeof b === "number") {
    result = a - b;
  } else {
    result = String(a).localeCompare(String(b));
  }
  return dir === "asc" ? result : -result;
}

function SortHeader({
  label,
  column,
  sortKey,
  sortDir,
  onSort,
  width,
  onResizeStart,
}: {
  label: string;
  column: SortKey;
  sortKey: SortKey;
  sortDir: SortDir;
  onSort: (key: SortKey) => void;
  width: number;
  onResizeStart: (column: SortKey, clientX: number) => void;
}) {
  const active = sortKey === column;
  return (
    <th
      className="relative px-3 py-3 font-medium"
      style={{ width, minWidth: width, maxWidth: width }}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`inline-flex max-w-full items-center gap-1 truncate uppercase tracking-[0.08em] transition hover:text-[var(--ink)] ${
          active ? "text-[var(--ink)]" : "text-[var(--muted)]"
        }`}
      >
        {label}
        <span className="font-mono text-[10px] opacity-80">
          {active ? (sortDir === "asc" ? "▲" : "▼") : "↕"}
        </span>
      </button>
      <span
        role="separator"
        aria-orientation="vertical"
        aria-label={`Resize ${label} column`}
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onResizeStart(column, e.clientX);
        }}
        className="absolute top-0 right-0 z-10 h-full w-1.5 cursor-col-resize touch-none select-none hover:bg-[var(--accent)]/40 active:bg-[var(--accent)]/60"
      />
    </th>
  );
}

const DEFAULT_WIDTHS: Record<SortKey, number> = {
  rank: 90,
  uid: 90,
  hotkey: 140,
  medianKappa3: 130,
  activity: 100,
  kappa3: 120,
  penalty: 100,
  score: 110,
};

const MIN_COL_WIDTH = 64;

function MinerTable({
  rows,
  showHotkey,
  highlightUids,
  focusUid,
  deltas,
  defaultSortKey = "rank",
  defaultSortDir = "asc",
}: {
  rows: MinerScore[];
  showHotkey?: boolean;
  highlightUids?: Set<number>;
  focusUid?: number;
  deltas?: Map<number, MinerDeltas>;
  defaultSortKey?: SortKey;
  defaultSortDir?: SortDir;
}) {
  const [sortKey, setSortKey] = useState<SortKey>(defaultSortKey);
  const [sortDir, setSortDir] = useState<SortDir>(defaultSortDir);
  const [widths, setWidths] = useState<Record<SortKey, number>>(DEFAULT_WIDTHS);
  const resizeRef = useRef<{
    column: SortKey;
    startX: number;
    startWidth: number;
  } | null>(null);

  const columns: SortKey[] = showHotkey
    ? [
        "rank",
        "uid",
        "hotkey",
        "medianKappa3",
        "activity",
        "kappa3",
        "penalty",
        "score",
      ]
    : ["rank", "uid", "medianKappa3", "activity", "kappa3", "penalty", "score"];

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const active = resizeRef.current;
      if (!active) return;
      const next = Math.max(
        MIN_COL_WIDTH,
        active.startWidth + (e.clientX - active.startX),
      );
      setWidths((prev) => ({ ...prev, [active.column]: next }));
    };
    const onUp = () => {
      resizeRef.current = null;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  const onResizeStart = (column: SortKey, clientX: number) => {
    resizeRef.current = {
      column,
      startX: clientX,
      startWidth: widths[column],
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };

  const onSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir(
      key === "rank" || key === "uid" || key === "hotkey" ? "asc" : "desc",
    );
  };

  const sortedRows = [...rows].sort((a, b) => {
    const left = a[sortKey];
    const right = b[sortKey];
    const primary = compareNullable(left, right, sortDir);
    if (primary !== 0) return primary;
    return a.uid - b.uid;
  });

  const tableWidth = columns.reduce((sum, key) => sum + widths[key], 0);
  const labels: Record<SortKey, string> = {
    rank: "Rank",
    uid: "UID",
    hotkey: "Hotkey",
    medianKappa3: "Median κ3",
    activity: "Activity",
    kappa3: "Kappa3",
    penalty: "Penalty",
    score: "Score",
  };

  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--line)] bg-[var(--panel)]">
      <table
        className="table-fixed text-left text-sm"
        style={{ width: tableWidth, minWidth: "100%" }}
      >
        <thead className="bg-[var(--panel-muted)] text-[11px]">
          <tr>
            {columns.map((column) => (
              <SortHeader
                key={column}
                label={labels[column]}
                column={column}
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={onSort}
                width={widths[column]}
                onResizeStart={onResizeStart}
              />
            ))}
          </tr>
        </thead>
        <tbody>
          {sortedRows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="px-3 py-8 text-center text-[var(--muted)]"
              >
                No miners found
              </td>
            </tr>
          ) : (
            sortedRows.map((row) => {
              const highlighted = highlightUids?.has(row.uid);
              const focused = focusUid === row.uid;
              const rowDelta = deltas?.get(row.uid);
              const changed = Boolean(rowDelta && Object.keys(rowDelta).length);
              return (
                <tr
                  key={row.uid}
                  className={`border-t border-[var(--line)] ${
                    focused
                      ? "bg-sky-100/80 ring-1 ring-inset ring-sky-300"
                      : highlighted
                        ? "bg-[var(--accent-soft)]"
                        : changed
                          ? "bg-amber-50/70"
                          : "hover:bg-[var(--panel-muted)]/70"
                  }`}
                >
                  <td
                    className="overflow-hidden px-3 py-2.5"
                    style={{ width: widths.rank }}
                  >
                    <ValueWithDelta
                      value={row.rank}
                      field="rank"
                      delta={rowDelta?.rank}
                      strong
                    />
                  </td>
                  <td
                    className="overflow-hidden px-3 py-2.5 font-mono tabular-nums"
                    style={{ width: widths.uid }}
                  >
                    {row.uid}
                    {focused ? (
                      <span className="ml-1 font-sans text-[10px] uppercase tracking-wide text-sky-700">
                        searched
                      </span>
                    ) : null}
                  </td>
                  {showHotkey ? (
                    <td
                      className="overflow-hidden px-3 py-2.5 font-mono text-xs text-[var(--muted)]"
                      style={{ width: widths.hotkey }}
                      title={row.hotkey}
                    >
                      {shortKey(row.hotkey)}
                    </td>
                  ) : null}
                  <td
                    className="overflow-hidden px-3 py-2.5"
                    style={{ width: widths.medianKappa3 }}
                  >
                    <ValueWithDelta
                      value={row.medianKappa3}
                      field="medianKappa3"
                      delta={rowDelta?.medianKappa3}
                    />
                  </td>
                  <td
                    className="overflow-hidden px-3 py-2.5"
                    style={{ width: widths.activity }}
                  >
                    <ValueWithDelta
                      value={row.activity}
                      field="activity"
                      delta={rowDelta?.activity}
                    />
                  </td>
                  <td
                    className="overflow-hidden px-3 py-2.5"
                    style={{ width: widths.kappa3 }}
                  >
                    <ValueWithDelta
                      value={row.kappa3}
                      field="kappa3"
                      delta={rowDelta?.kappa3}
                    />
                  </td>
                  <td
                    className="overflow-hidden px-3 py-2.5"
                    style={{ width: widths.penalty }}
                  >
                    <ValueWithDelta
                      value={row.penalty}
                      field="penalty"
                      delta={rowDelta?.penalty}
                    />
                  </td>
                  <td
                    className="overflow-hidden px-3 py-2.5"
                    style={{ width: widths.score }}
                  >
                    <ValueWithDelta
                      value={row.score}
                      field="score"
                      delta={rowDelta?.score}
                      strong
                    />
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

type SearchMode = "coldkey" | "uid";

export default function Home() {
  const [searchMode, setSearchMode] = useState<SearchMode>("coldkey");
  const [coldkey, setColdkey] = useState(DEFAULT_COLDKEY);
  const [inputColdkey, setInputColdkey] = useState(DEFAULT_COLDKEY);
  const [inputUid, setInputUid] = useState("");
  const [queriedUid, setQueriedUid] = useState<number | undefined>();
  const [data, setData] = useState<RanksResponse | null>(null);
  const [deltas, setDeltas] = useState<DeltaMaps>({
    myMiners: new Map(),
    topMiners: new Map(),
  });
  const [changeSummary, setChangeSummary] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const previousRef = useRef<RanksResponse | null>(null);

  const load = useCallback(async (opts: { coldkey?: string; uid?: number }) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (opts.uid !== undefined) {
        params.set("uid", String(opts.uid));
      } else {
        params.set("coldkey", opts.coldkey || DEFAULT_COLDKEY);
      }

      const res = await fetch(`/api/ranks?${params.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as RanksResponse;
      if (!res.ok || json.error) {
        throw new Error(json.error || `Request failed (${res.status})`);
      }

      const prev = previousRef.current;
      const sameColdkey = prev?.coldkey === json.coldkey;
      const nextDeltas: DeltaMaps = {
        myMiners: sameColdkey
          ? computeDeltas(prev?.myMiners, json.myMiners)
          : new Map(),
        topMiners: sameColdkey
          ? computeDeltas(prev?.topMiners, json.topMiners)
          : new Map(),
      };

      const changed = countChangedMiners(nextDeltas);
      if (!prev || !sameColdkey) {
        setChangeSummary(
          json.queriedUid !== undefined
            ? `Loaded coldkey for UID ${json.queriedUid} — showing all ${json.myMiners.length} linked miners.`
            : null,
        );
      } else if (changed === 0) {
        setChangeSummary("No metric changes since last refresh.");
      } else {
        setChangeSummary(
          `${changed} miner${changed === 1 ? "" : "s"} updated — green = improved, red = declined.`,
        );
      }

      setDeltas(nextDeltas);
      setData(json);
      setColdkey(json.coldkey);
      setInputColdkey(json.coldkey);
      setQueriedUid(json.queriedUid);
      if (json.queriedUid !== undefined) {
        setInputUid(String(json.queriedUid));
        setSearchMode("uid");
      }
      previousRef.current = json;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load({ coldkey: DEFAULT_COLDKEY });
  }, [load]);

  const onLoad = () => {
    if (searchMode === "uid") {
      const uid = Number(inputUid.trim());
      if (!Number.isInteger(uid) || uid < 0) {
        setError("Enter a valid UID (non-negative integer)");
        return;
      }
      void load({ uid });
      return;
    }
    void load({ coldkey: inputColdkey || DEFAULT_COLDKEY });
  };

  const onRefresh = () => {
    if (queriedUid !== undefined) {
      void load({ uid: queriedUid });
      return;
    }
    void load({ coldkey });
  };

  const myUids = new Set((data?.myMiners ?? []).map((m) => m.uid));
  const updatedLabel = data?.updatedAt
    ? new Date(data.updatedAt).toLocaleString()
    : "—";

  return (
    <main className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 border-b border-[var(--line)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
            SN79 · TAOS
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-4xl">
            Miner Rank Monitor
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">
            Live ranks from{" "}
            <a
              className="underline decoration-[var(--line)] underline-offset-2 hover:text-[var(--accent)]"
              href="https://taos.simulate.trading/"
              target="_blank"
              rel="noreferrer"
            >
              taos.simulate.trading
            </a>
            . Search by coldkey or UID — UID lookup loads every miner on that
            coldkey. Median κ3 / Kappa3 show (+/−) when they change on refresh.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:items-end">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchMode("coldkey")}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] ${
                searchMode === "coldkey"
                  ? "bg-[var(--ink)] text-[var(--paper)]"
                  : "bg-[var(--panel-muted)] text-[var(--muted)]"
              }`}
            >
              Coldkey
            </button>
            <button
              type="button"
              onClick={() => setSearchMode("uid")}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] ${
                searchMode === "uid"
                  ? "bg-[var(--ink)] text-[var(--paper)]"
                  : "bg-[var(--panel-muted)] text-[var(--muted)]"
              }`}
            >
              UID
            </button>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            {searchMode === "coldkey" ? (
              <input
                value={inputColdkey}
                onChange={(e) => setInputColdkey(e.target.value.trim())}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onLoad();
                }}
                placeholder="Coldkey SS58"
                className="w-full min-w-[280px] rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-2 font-mono text-xs outline-none ring-[var(--accent)] focus:ring-2 sm:w-[420px]"
                spellCheck={false}
              />
            ) : (
              <input
                value={inputUid}
                onChange={(e) =>
                  setInputUid(e.target.value.replace(/[^\d]/g, ""))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") onLoad();
                }}
                placeholder="Miner UID (e.g. 121)"
                className="w-full min-w-[180px] rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-2 font-mono text-xs outline-none ring-[var(--accent)] focus:ring-2 sm:w-[220px]"
                inputMode="numeric"
              />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onLoad}
                disabled={loading}
                className="rounded-lg bg-[var(--ink)] px-4 py-2 text-sm font-medium text-[var(--paper)] transition hover:opacity-90 disabled:opacity-50"
              >
                Load
              </button>
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-4 py-2 text-sm font-medium text-[var(--ink)] transition hover:bg-[var(--panel-muted)] disabled:opacity-50"
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full border-2 border-[var(--accent)] border-t-transparent ${
                    loading ? "animate-spin" : ""
                  }`}
                />
                Refresh
              </button>
            </div>
          </div>
          <p className="text-xs text-[var(--muted)]">
            Updated {updatedLabel}
            {loading ? " · refreshing…" : ""}
          </p>
        </div>
      </header>

      {error ? (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      {changeSummary ? (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-sm text-[var(--ink)]">
          {changeSummary}
        </div>
      ) : null}

      <div className="flex flex-1 flex-col gap-8">
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-xl font-semibold text-[var(--ink)]">
              My Miners
            </h2>
            <span className="text-xs text-[var(--muted)]">
              {data?.myMiners.length ?? 0} UID
              {(data?.myMiners.length ?? 0) === 1 ? "" : "s"} · coldkey{" "}
              <span className="font-mono">{shortKey(coldkey)}</span>
              {queriedUid !== undefined ? ` · from UID ${queriedUid}` : ""}
            </span>
          </div>
          <MinerTable
            rows={data?.myMiners ?? []}
            showHotkey
            focusUid={queriedUid}
            deltas={deltas.myMiners}
          />
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-xl font-semibold text-[var(--ink)]">
              Top 1–20
            </h2>
            <span className="text-xs text-[var(--muted)]">
              by placement / score · drag column edges to resize
            </span>
          </div>
          <MinerTable
            rows={data?.topMiners ?? []}
            highlightUids={myUids}
            focusUid={queriedUid}
            deltas={deltas.topMiners}
          />
          <p className="text-xs text-[var(--muted)]">
            Search by UID to load that coldkey&apos;s full miner set. Changed
            cells (including Median κ3 / Kappa3) show (+/−) after refresh.
          </p>
        </section>
      </div>
    </main>
  );
}
