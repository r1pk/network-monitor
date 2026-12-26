import type { SnapshotMetrics } from './snapshot-metrics.type';

export type Snapshot = SnapshotMetrics & {
  id: number;
  provider: string | null;
  host: string | null;
  url: string | null;
  timestamp: string;
};
