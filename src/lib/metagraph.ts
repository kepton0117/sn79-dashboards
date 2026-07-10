import { compactFromU8a } from "@polkadot/util";
import { decodeAddress, encodeAddress, u8aToHex } from "@/lib/ss58";
import type { MinerIdentity } from "@/lib/taostats";

const RPC_URL =
  process.env.BITTENSOR_RPC_URL ||
  "https://entrypoint-finney.opentensor.ai:443";

const NETUID = 79;

export type NeuronInfoLite = {
  hotkey: string;
  coldkey: string;
  uid: number;
};

class ScaleReader {
  private offset = 0;

  constructor(private readonly data: Uint8Array) {}

  u8() {
    return this.data[this.offset++];
  }

  bool() {
    return this.u8() !== 0;
  }

  compact(): bigint {
    const [offset, value] = compactFromU8a(this.data.subarray(this.offset));
    this.offset += offset;
    return BigInt(value.toString());
  }

  compactNumber() {
    return Number(this.compact());
  }

  u16() {
    const value = this.data[this.offset] | (this.data[this.offset + 1] << 8);
    this.offset += 2;
    return value;
  }

  u64() {
    this.offset += 8;
  }

  u128() {
    this.offset += 16;
  }

  accountId() {
    const bytes = this.data.subarray(this.offset, this.offset + 32);
    this.offset += 32;
    return encodeAddress(bytes, 42);
  }

  axonInfo() {
    this.u64();
    this.offset += 4;
    this.u128();
    this.u16();
    this.u8();
    this.u8();
    this.u8();
    this.u8();
  }

  prometheusInfo() {
    this.u64();
    this.offset += 4;
    this.u128();
    this.u16();
    this.u8();
  }

  stakeVec() {
    const len = this.compactNumber();
    for (let i = 0; i < len; i++) {
      this.offset += 32;
      this.compact();
    }
  }

  neuronInfoLite(): NeuronInfoLite {
    const hotkey = this.accountId();
    const coldkey = this.accountId();
    const uid = this.compactNumber();
    this.compact();
    this.bool();
    this.axonInfo();
    this.prometheusInfo();
    this.stakeVec();
    this.compact();
    this.compact();
    this.compact();
    this.compact();
    this.compact();
    this.compact();
    this.compact();
    this.compact();
    this.bool();
    this.compact();
    return { hotkey, coldkey, uid };
  }

  vecNeuronInfoLite(): NeuronInfoLite[] {
    const len = this.compactNumber();
    const out: NeuronInfoLite[] = [];
    for (let i = 0; i < len; i++) {
      out.push(this.neuronInfoLite());
    }
    return out;
  }
}

async function fetchNeuronsLiteBytes(): Promise<Uint8Array> {
  const res = await fetch(RPC_URL, {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: 1,
      jsonrpc: "2.0",
      method: "neuronInfo_getNeuronsLite",
      params: [NETUID],
    }),
  });

  if (!res.ok) {
    throw new Error(`Subtensor RPC failed (${res.status})`);
  }

  const json = (await res.json()) as {
    result?: number[] | string;
    error?: { message?: string };
  };

  if (json.error) {
    throw new Error(json.error.message || "Subtensor RPC error");
  }

  if (!json.result) {
    throw new Error("Empty metagraph response");
  }

  if (typeof json.result === "string") {
    const hex = json.result.startsWith("0x")
      ? json.result.slice(2)
      : json.result;
    return Uint8Array.from(Buffer.from(hex, "hex"));
  }

  return Uint8Array.from(json.result);
}

export async function fetchMetagraphNeurons(): Promise<NeuronInfoLite[]> {
  const bytes = await fetchNeuronsLiteBytes();
  return new ScaleReader(bytes).vecNeuronInfoLite();
}

export async function fetchMinerUidsFromChain(
  coldkey: string,
): Promise<MinerIdentity[]> {
  const neurons = await fetchMetagraphNeurons();
  const target = u8aToHex(decodeAddress(coldkey));

  return neurons
    .filter((n) => u8aToHex(decodeAddress(n.coldkey)) === target)
    .map((n) => ({ uid: n.uid, hotkey: n.hotkey }))
    .sort((a, b) => a.uid - b.uid);
}

/** Resolve a UID to its coldkey, then return every miner under that coldkey. */
export async function fetchMinersByUid(
  uid: number,
): Promise<{ coldkey: string; miners: MinerIdentity[] }> {
  const neurons = await fetchMetagraphNeurons();
  const match = neurons.find((n) => n.uid === uid);
  if (!match) {
    throw new Error(`UID ${uid} not found on SN79 metagraph`);
  }

  const target = u8aToHex(decodeAddress(match.coldkey));
  const miners = neurons
    .filter((n) => u8aToHex(decodeAddress(n.coldkey)) === target)
    .map((n) => ({ uid: n.uid, hotkey: n.hotkey }))
    .sort((a, b) => a.uid - b.uid);

  return { coldkey: match.coldkey, miners };
}
