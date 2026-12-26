import type { SnapshotData } from '../../snapshot/type/snapshot-data.type';

export abstract class SpeedtestProvider {
  public abstract run(): Promise<SnapshotData | null>;
}
