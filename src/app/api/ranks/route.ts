import { NextRequest, NextResponse } from "next/server";
import { buildMinerScore, fetchAllMinerMetrics } from "@/lib/taos";
import {
  fetchMinerUidsForColdkey,
  fetchMinersForUidQuery,
  getDefaultColdkey,
} from "@/lib/taostats";
import type { RanksResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const uidParam = request.nextUrl.searchParams.get("uid")?.trim();
  const coldkeyParam = request.nextUrl.searchParams.get("coldkey")?.trim();

  let coldkey = coldkeyParam || getDefaultColdkey();
  let queriedUid: number | undefined;

  try {
    const metricsPromise = fetchAllMinerMetrics();

    let identities;
    if (uidParam !== undefined && uidParam !== "") {
      const uid = Number(uidParam);
      if (!Number.isInteger(uid) || uid < 0) {
        throw new Error("UID must be a non-negative integer");
      }
      const resolved = await fetchMinersForUidQuery(uid);
      coldkey = resolved.coldkey;
      identities = resolved.miners;
      queriedUid = uid;
    } else {
      identities = await fetchMinerUidsForColdkey(coldkey);
    }

    const metrics = await metricsPromise;

    const myMiners = identities.map((id) =>
      buildMinerScore(id.uid, metrics, id.hotkey || undefined),
    );

    const allUids = [...metrics.placement.keys()];
    const topMiners = allUids
      .map((uid) => buildMinerScore(uid, metrics))
      .filter((m) => m.rank !== null)
      .sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999))
      .slice(0, 20);

    const body: RanksResponse = {
      coldkey,
      updatedAt: new Date().toISOString(),
      myMiners,
      topMiners,
      queriedUid,
    };

    return NextResponse.json(body);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load ranks";
    const body: RanksResponse = {
      coldkey,
      updatedAt: new Date().toISOString(),
      myMiners: [],
      topMiners: [],
      queriedUid,
      error: message,
    };
    return NextResponse.json(body, { status: 500 });
  }
}
