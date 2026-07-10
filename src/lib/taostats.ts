import { fetchMinerUidsFromChain, fetchMinersByUid } from "@/lib/metagraph";

export type MinerIdentity = {
  uid: number;
  hotkey: string;
};

const DEFAULT_COLDKEY =
  "5HZ6SkYNHhWBC4Dqpf2LqcCeZs9e3eupEH7ZDgFeZEfqi3bz";

export function getDefaultColdkey() {
  return process.env.COLDKEY || DEFAULT_COLDKEY;
}

function envFallbackUids(): MinerIdentity[] {
  return (process.env.COLDKEY_UIDS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Number(s))
    .filter((n) => Number.isFinite(n))
    .map((uid) => ({ uid, hotkey: "" }));
}

/**
 * Discover miner UIDs for a coldkey from the live SN79 metagraph on-chain.
 * Falls back to COLDKEY_UIDS env (comma-separated) if the RPC decode fails.
 */
export async function fetchMinerUidsForColdkey(
  coldkey: string,
): Promise<MinerIdentity[]> {
  try {
    const fromChain = await fetchMinerUidsFromChain(coldkey);
    if (fromChain.length > 0) {
      return fromChain;
    }
  } catch (error) {
    console.error("Failed to load metagraph from chain:", error);
  }

  return envFallbackUids();
}

/** Look up a UID, then return that coldkey's full miner set. */
export async function fetchMinersForUidQuery(uid: number): Promise<{
  coldkey: string;
  miners: MinerIdentity[];
}> {
  return fetchMinersByUid(uid);
}
