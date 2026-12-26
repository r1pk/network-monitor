import { execFile } from 'node:child_process';

import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';

import type { SnapshotData } from '../../snapshot/type/snapshot-data.type';
import configuration from '../speedtest.config';
import type { SpeedtestResult } from '../type/speedtest-result.type';
import { SpeedtestProvider } from './speedtest-provider';

@Injectable()
export class OoklaSpeedtestProvider extends SpeedtestProvider {
  private static readonly EXECUTION_TIMEOUT_MS = 120_000;

  private readonly logger = new Logger(OoklaSpeedtestProvider.name);

  constructor(
    @Inject(configuration.KEY)
    private readonly config: ConfigType<typeof configuration>,
  ) {
    super();
  }

  public run(): Promise<SnapshotData | null> {
    const args = this.getSpeedtestArguments();
    const opts = { timeout: OoklaSpeedtestProvider.EXECUTION_TIMEOUT_MS, killSignal: 'SIGKILL' as const };

    return new Promise((resolve) => {
      execFile('speedtest', args, opts, (exception, stdout) => {
        try {
          if (exception) {
            throw exception;
          }

          const result = JSON.parse(stdout) as SpeedtestResult;

          return resolve({
            provider: 'ookla',
            download: result.download.bandwidth,
            upload: result.upload.bandwidth,
            ping: result.ping.latency,
            loss: result.packetLoss,
            host: result.server.host,
            url: result.result.url,
          });
        } catch (error) {
          if (error instanceof Error) {
            this.logger.warn(`Speedtest measurement failed: ${error.message}`);
          }

          return resolve(null);
        }
      });
    });
  }

  private getSpeedtestArguments(): string[] {
    const customSpeedtestArguments = this.config.arguments;
    const defaultSpeedtestArguments = ['--format=json'];

    if (!customSpeedtestArguments) {
      return defaultSpeedtestArguments;
    }

    return customSpeedtestArguments.split(/\s+/).concat(defaultSpeedtestArguments);
  }
}
