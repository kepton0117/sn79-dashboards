# SN79 Miner Rank Monitor

Next.js dashboard for tracking your TAOS (Subnet 79) miner ranks using live metrics from [taos.simulate.trading](https://taos.simulate.trading/) and miner UIDs from [taostats](https://taostats.io/subnets/79/metagraph).

## Features

- Resolves miner UIDs from your coldkey
- Shows rank, median kappa3, activity, kappa3, penalty, and score
- Right panel with current top 1–20 miners
- Refresh button to reload live data

## Setup

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Optional env

Create `.env.local`:

```env
COLDKEY=5HZ6SkYNHhWBC4Dqpf2LqcCeZs9e3eupEH7ZDgFeZEfqi3bz
BITTENSOR_RPC_URL=https://entrypoint-finney.opentensor.ai:443
# Fallback UIDs if chain RPC fails
COLDKEY_UIDS=2,5,11,27,66,74,80,112,121,124,128,155,195
```

## Data sources

- **Scores / ranks**: Grafana Prometheus proxy on `taos.simulate.trading` (`miner_gauges`)
- **UID discovery**: live SN79 metagraph via `neuronInfo_getNeuronsLite` on Finney RPC
