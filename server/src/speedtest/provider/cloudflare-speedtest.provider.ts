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
  private static readonly PING_ATTEMPTS = 7;
  private static readonly SPEED_ATTEMPTS = 3;

  private readonly logger = new Logger(CloudflareSpeedtestProvider.name);

  public async run(): Promise<SnapshotData | null> {
    const signal = AbortSignal.timeout(CloudflareSpeedtestProvider.EXECUTION_TIMEOUT_MS);

    try {
      // Warm up the connection so TLS setup does not inflate ping samples.
      await this.measureRequest('/__down?bytes=0', signal);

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

  private async measureLatency(signal: AbortSignal): Promise<number> {
    const samples: number[] = [];

    for (let attempt = 0; attempt < CloudflareSpeedtestProvider.PING_ATTEMPTS; attempt += 1) {
      const measurement = await this.measureRequest('/__down?bytes=0', signal);

      // Server-Timing reports processing time on Cloudflare's side, which is not network latency.
      const sample = Math.max(measurement.duration.response - measurement.duration.server, 0);

      samples.push(sample);
    }

    return CloudflareSpeedtestProvider.median(samples);
  }

  private async measureDownloadSpeed(signal: AbortSignal): Promise<number> {
    const samples: number[] = [];
    const url = `/__down?bytes=${CloudflareSpeedtestProvider.DOWNLOAD_BYTES}`;

    for (let attempt = 0; attempt < CloudflareSpeedtestProvider.SPEED_ATTEMPTS; attempt += 1) {
      const measurement = await this.measureRequest(url, signal);
      const sample = measurement.bytes / (Math.max(measurement.duration.transfer, 1) / 1000);

      samples.push(sample);
    }

    return CloudflareSpeedtestProvider.median(samples);
  }

  private async measureUploadSpeed(signal: AbortSignal, ping: number): Promise<number> {
    const samples: number[] = [];
    const body = new Uint8Array(CloudflareSpeedtestProvider.UPLOAD_BYTES);

    for (let attempt = 0; attempt < CloudflareSpeedtestProvider.SPEED_ATTEMPTS; attempt += 1) {
      const measurement = await this.measureRequest('/__up', signal, {
        method: 'POST',
        headers: { 'content-type': 'application/octet-stream' },
        body: body,
      });

      // Response headers arrive one RTT after the upload finishes.
      const transferDuration = Math.max(measurement.duration.response - ping, 1);
      const sample = CloudflareSpeedtestProvider.UPLOAD_BYTES / (transferDuration / 1000);

      samples.push(sample);
    }

    return CloudflareSpeedtestProvider.median(samples);
  }

  private async measureRequest(url: string, signal: AbortSignal, init?: RequestInit): Promise<Measurement> {
    const startedAt = performance.now();
    const response = await fetch(`${CloudflareSpeedtestProvider.BASE_URL}${url}`, { ...init, signal: signal });

    if (!response.ok) {
      throw new Error(`Cloudflare responded with HTTP ${response.status}`);
    }

    const responseAt = performance.now();
    const serverDuration = CloudflareSpeedtestProvider.getServerDuration(response);
    const body = await response.arrayBuffer();

    return {
      duration: {
        response: responseAt - startedAt,
        transfer: performance.now() - responseAt,
        server: serverDuration,
      },
      bytes: body.byteLength,
    };
  }

  private static getServerDuration(response: Response): number {
    const header = response.headers.get('server-timing');

    if (!header) {
      return 0;
    }

    const requestDuration = header.match(/(?:^|,\s*)cfReq(?:uest)?Dur(?:ation)?;\s*dur=([0-9.]+)/i);

    if (requestDuration) {
      return Number(requestDuration[1]);
    }

    let duration = 0;

    for (const match of header.matchAll(/(?:^|,\s*)cfSpeed[a-zA-Z]*;\s*dur=([0-9.]+)/gi)) {
      duration += Number(match[1]);
    }

    return duration;
  }

  private static median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);

    return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
  }
}
