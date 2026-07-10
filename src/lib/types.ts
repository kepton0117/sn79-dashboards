export type MinerScore = {
  uid: number;
  hotkey?: string;
  rank: number | null;
  medianKappa3: number | null;
  activity: number | null;
  kappa3: number | null;
  penalty: number | null;
  score: number | null;
  kappaScore: number | null;
};

export type RanksResponse = {
  coldkey: string;
  updatedAt: string;
  myMiners: MinerScore[];
  topMiners: MinerScore[];
  /** Present when the request was resolved from a UID search. */
  queriedUid?: number;
  error?: string;
};
