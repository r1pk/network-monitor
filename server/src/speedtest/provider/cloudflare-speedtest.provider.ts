import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';

import type { SnapshotData } from '../../snapshot/type/snapshot-data.type';
import configuration from '../speedtest.config';
import { median } from '../utility/median.utility';
import { parseServerDuration } from '../utility/parse-server-duration.utility';
import { SpeedtestProvider } from './speedtest-provider';

@Injectable()
export class CloudflareSpeedtestProvider extends SpeedtestProvider {
  private static readonly EXECUTION_TIMEOUT_MS = 120_000;
  private static readonly BASE_URL = 'https://speed.cloudflare.com';
  private static readonly WARMUP_BYTES = 10_000;
  private static readonly DOWNLOAD_STREAMS = 2;
  private static readonly DOWNLOAD_RAMP_UP_FRACTION = 0.5;
  private static readonly UPLOAD_STREAMS = 2;
  private static readonly PING_ATTEMPTS = 3;

  private readonly logger = new Logger(CloudflareSpeedtestProvider.name);

  constructor(
    @Inject(configuration.KEY)
    private readonly config: ConfigType<typeof configuration>,
  ) {
    super();
  }

  public async run(): Promise<SnapshotData | null> {
    const signal = AbortSignal.timeout(CloudflareSpeedtestProvider.EXECUTION_TIMEOUT_MS);

    try {
      // Warm up the connection so TLS setup does not inflate ping samples.
      await this.warmup(signal);

      const ping = await this.measureLatency(signal);
      const download = await this.measureDownloadSpeed(signal);
      const upload = await this.measureUploadSpeed(signal, ping);

      return {
        provider: 'cloudflare',
        download: download,
        upload: upload,
        ping: ping,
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

  private async warmup(signal: AbortSignal): Promise<void> {
    const response = await this.request(`/__down?bytes=${CloudflareSpeedtestProvider.WARMUP_BYTES}`, signal);

    await response.arrayBuffer();
  }

  private async measureLatency(signal: AbortSignal): Promise<number> {
    const samples: number[] = [];

    for (let attempt = 0; attempt < CloudflareSpeedtestProvider.PING_ATTEMPTS; attempt += 1) {
      const startedAt = performance.now();
      const response = await this.request('/__down?bytes=0', signal);

      // Server-Timing reports processing time on Cloudflare's side, which is not network latency.
      const sample = Math.max(performance.now() - startedAt - parseServerDuration(response), 0);

      await response.arrayBuffer();
      samples.push(sample);
    }

    return median(samples);
  }

  private async measureDownloadSpeed(signal: AbortSignal): Promise<number> {
    const samples = await Promise.all(
      Array.from({ length: CloudflareSpeedtestProvider.DOWNLOAD_STREAMS }, () => this.measureDownloadStream(signal)),
    );

    return samples.reduce((total, sample) => total + sample, 0);
  }

  private async measureDownloadStream(signal: AbortSignal): Promise<number> {
    const url = `/__down?bytes=${this.config.bytes.download}`;
    const response = await this.request(url, signal);

    if (!response.body) {
      throw new Error('Cloudflare returned an empty response body');
    }

    const reader = response.body.getReader();
    const points: [number, number][] = [];
    let bytes = 0;

    for (;;) {
      const { done, value } = await reader.read();

      if (done || !value) {
        break;
      }

      bytes += value.byteLength;
      points.push([bytes, performance.now()]);
    }

    const start = points.find(([value]) => value >= bytes * CloudflareSpeedtestProvider.DOWNLOAD_RAMP_UP_FRACTION);
    const end = points.at(-1);

    if (!start || !end || end[0] <= start[0] || end[1] <= start[1]) {
      throw new Error('Cloudflare download was too short to measure');
    }

    return ((end[0] - start[0]) * 1000) / (end[1] - start[1]);
  }

  private async measureUploadSpeed(signal: AbortSignal, ping: number): Promise<number> {
    const body = new Uint8Array(this.config.bytes.upload);
    const startedAt = performance.now();
    const responses = await Promise.all(
      Array.from({ length: CloudflareSpeedtestProvider.UPLOAD_STREAMS }, async () => {
        const response = await this.request('/__up', signal, {
          method: 'POST',
          headers: { 'content-type': 'application/octet-stream' },
          body: body,
        });
        const responseAt = performance.now();

        await response.arrayBuffer();

        return responseAt;
      }),
    );

    // Response headers arrive one RTT after the upload finishes.
    const duration = Math.max(Math.max(...responses) - startedAt - ping, 1);

    return (body.byteLength * CloudflareSpeedtestProvider.UPLOAD_STREAMS) / (duration / 1000);
  }

  private async request(url: string, signal: AbortSignal, init?: RequestInit): Promise<Response> {
    const response = await fetch(`${CloudflareSpeedtestProvider.BASE_URL}${url}`, { ...init, signal: signal });

    if (!response.ok) {
      throw new Error(`Cloudflare responded with HTTP ${response.status}`);
    }

    return response;
  }
}
