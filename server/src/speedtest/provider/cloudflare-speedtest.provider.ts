import { Injectable, Logger } from '@nestjs/common';

import type { SnapshotData } from '../../snapshot/type/snapshot-data.type';
import type { Measurement } from '../type/measurement.type';
import { SpeedtestProvider } from './speedtest-provider';

@Injectable()
export class CloudflareSpeedtestProvider extends SpeedtestProvider {
  private static readonly EXECUTION_TIMEOUT_MS = 120_000;
  private static readonly BASE_URL = 'https://speed.cloudflare.com';
  private static readonly DOWNLOAD_BYTES = 10_000_000;
  private static readonly UPLOAD_BYTES = 5_000_000;
  private static readonly PING_ATTEMPTS = 5;

  private readonly logger = new Logger(CloudflareSpeedtestProvider.name);

  public async run(): Promise<SnapshotData | null> {
    const signal = AbortSignal.timeout(CloudflareSpeedtestProvider.EXECUTION_TIMEOUT_MS);

    try {
      // Warm up the connection so TLS setup does not inflate the ping average.
      await this.measure('/__down?bytes=0', signal);

      let ping = 0;

      for (let attempt = 0; attempt < CloudflareSpeedtestProvider.PING_ATTEMPTS; attempt += 1) {
        ping += (await this.measure('/__down?bytes=0', signal)).duration;
      }

      const download = await this.measure(`/__down?bytes=${CloudflareSpeedtestProvider.DOWNLOAD_BYTES}`, signal);
      const upload = await this.measure('/__up', signal, {
        method: 'POST',
        headers: { 'content-type': 'application/octet-stream' },
        body: new Uint8Array(CloudflareSpeedtestProvider.UPLOAD_BYTES),
      });

      return {
        provider: 'cloudflare',
        download: download.bytes / (download.duration / 1000),
        upload: CloudflareSpeedtestProvider.UPLOAD_BYTES / (upload.duration / 1000),
        ping: ping / CloudflareSpeedtestProvider.PING_ATTEMPTS,
        loss: null,
        host: 'speed.cloudflare.com',
        url: null,
      };
    } catch (error) {
      if (error instanceof Error) {
        this.logger.warn(`Cloudflare measurement failed: ${error.message}`);
      }

      return null;
    }
  }

  private async measure(url: string, signal: AbortSignal, init?: RequestInit): Promise<Measurement> {
    const startedAt = performance.now();
    const response = await fetch(`${CloudflareSpeedtestProvider.BASE_URL}${url}`, { ...init, signal });

    if (!response.ok) {
      throw new Error(`Cloudflare responded with HTTP ${response.status}`);
    }

    const body = await response.arrayBuffer();

    return { duration: performance.now() - startedAt, bytes: body.byteLength };
  }
}
