const GRAFANA_PROM_BASE =
  "https://taos.simulate.trading/api/datasources/proxy/uid/c7665619-8b04-4227-9882-a44e8dad57a6/api/v1/query";

const NETUID = "79";

type PromResult = {
  metric: Record<string, string>;
  value: [number, string];
};

async function queryPrometheus(expr: string): Promise<PromResult[]> {
  const url = `${GRAFANA_PROM_BASE}?query=${encodeURIComponent(expr)}`;
  const res = await fetch(url, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });

  if (!res.ok) {
    throw new Error(`Prometheus query failed (${res.status})`);
  }

  const data = (await res.json()) as {
    status: string;
    data?: { result?: PromResult[] };
    error?: string;
  };

  if (data.status !== "success") {
    throw new Error(data.error || "Prometheus query unsuccessful");
  }

  return data.data?.result ?? [];
}

function toMap(results: PromResult[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const row of results) {
    const uid = Number(row.metric.agent_id);
    const value = Number(row.value[1]);
    if (Number.isFinite(uid) && Number.isFinite(value)) {
      map.set(uid, value);
    }
  }
  return map;
}

export async function fetchAllMinerMetrics() {
  const gauges = [
    "placement",
    "kappa",
    "activity_factor",
    "kappa_penalty",
    "activity_weighted_normalized_median_kappa",
    "score",
    "kappa_score",
  ] as const;

  const queries = gauges.map((name) =>
    queryPrometheus(
      `avg by (agent_id) (miner_gauges{netuid="${NETUID}",miner_gauge_name="${name}"})`,
    ),
  );

  const [
    placement,
    kappa,
    activity,
    penalty,
    medianKappa,
    score,
    kappaScore,
  ] = await Promise.all(queries);

  return {
    placement: toMap(placement),
    /** Raw intraday kappa3. */
    kappa: toMap(kappa),
    activity: toMap(activity),
    penalty: toMap(penalty),
    /** Activity-weighted normalized median kappa3. */
    medianKappa: toMap(medianKappa),
    score: toMap(score),
    /** Normalized kappa3 score (Grafana "Kappa3 Score"). */
    kappaScore: toMap(kappaScore),
  };
}

export function buildMinerScore(
  uid: number,
  metrics: Awaited<ReturnType<typeof fetchAllMinerMetrics>>,
  hotkey?: string,
) {
  const placement = metrics.placement.get(uid);
  return {
    uid,
    hotkey,
    rank: placement === undefined ? null : placement + 1,
    // Median κ3 → activity-weighted normalized median kappa
    medianKappa3: metrics.medianKappa.get(uid) ?? null,
    activity: metrics.activity.get(uid) ?? null,
    // Kappa3 → raw kappa3 (Grafana "Kappa3" panel)
    kappa3: metrics.kappa.get(uid) ?? null,
    penalty: metrics.penalty.get(uid) ?? null,
    score: metrics.score.get(uid) ?? null,
    kappaScore: metrics.kappaScore.get(uid) ?? null,
  };
}
