import { Injectable, Logger } from '@nestjs/common';

import type { SnapshotData } from '../../snapshot/type/snapshot-data.type';
import { SpeedtestProvider } from './speedtest-provider';

@Injectable()
export class CloudflareSpeedtestProvider extends SpeedtestProvider {
  private static readonly EXECUTION_TIMEOUT_MS = 120_000;
  private static readonly BASE_URL = 'https://speed.cloudflare.com';
  private static readonly DOWNLOAD_BYTES = 10_000_000;
  private static readonly UPLOAD_BYTES = 5_000_000;
  private static readonly PING_ATTEMPTS = 3;

  private readonly logger = new Logger(CloudflareSpeedtestProvider.name);

  public async run(): Promise<SnapshotData | null> {
    const signal = AbortSignal.timeout(CloudflareSpeedtestProvider.EXECUTION_TIMEOUT_MS);

    try {
      const ping = await this.measurePing(signal);
      const download = await this.measureDownload(signal);
      const upload = await this.measureUpload(signal);

      return {
        download,
        upload,
        ping,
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

  private async measurePing(signal: AbortSignal): Promise<number> {
    const latencies: number[] = [];

    for (let attempt = 0; attempt < CloudflareSpeedtestProvider.PING_ATTEMPTS; attempt += 1) {
      const startedAt = performance.now();
      const response = await fetch(`${CloudflareSpeedtestProvider.BASE_URL}/__down?bytes=0`, { signal });

      this.ensureSuccessfulResponse(response);
      await response.arrayBuffer();
      latencies.push(performance.now() - startedAt);
    }

    const totalLatency = latencies.reduce((total, latency) => total + latency, 0);

    return totalLatency / latencies.length;
  }

  private async measureDownload(signal: AbortSignal): Promise<number> {
    const startedAt = performance.now();
    const response = await fetch(
      `${CloudflareSpeedtestProvider.BASE_URL}/__down?bytes=${CloudflareSpeedtestProvider.DOWNLOAD_BYTES}`,
      { signal },
    );

    this.ensureSuccessfulResponse(response);
    const body = await response.arrayBuffer();

    return body.byteLength / ((performance.now() - startedAt) / 1000);
  }

  private async measureUpload(signal: AbortSignal): Promise<number> {
    const body = new Uint8Array(CloudflareSpeedtestProvider.UPLOAD_BYTES);
    const startedAt = performance.now();
    const response = await fetch(`${CloudflareSpeedtestProvider.BASE_URL}/__up`, {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body,
      signal,
    });

    this.ensureSuccessfulResponse(response);
    await response.arrayBuffer();

    return body.byteLength / ((performance.now() - startedAt) / 1000);
  }

  private ensureSuccessfulResponse(response: Response): void {
    if (!response.ok) {
      throw new Error(`Cloudflare responded with HTTP ${response.status}`);
    }
  }
}
