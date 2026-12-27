import { Injectable, Logger } from '@nestjs/common';

import type { SnapshotData } from '../../snapshot/type/snapshot-data.type';
import type { Measurement } from '../type/measurement.type';
import { median } from '../utility/median.utility';
import { parseServerDuration } from '../utility/parse-server-duration.utility';
import { SpeedtestProvider } from './speedtest-provider';

@Injectable()
export class CloudflareSpeedtestProvider extends SpeedtestProvider {
  private static readonly EXECUTION_TIMEOUT_MS = 120_000;
  private static readonly BASE_URL = 'https://speed.cloudflare.com';
  private static readonly WARMUP_BYTES = 10_000;
  private static readonly DOWNLOAD_STREAMS = 2;
  private static readonly DOWNLOAD_BYTES = 7_000_000;
  // Ignore the TCP slow-start ramp and measure only the tail of the transfer.
  private static readonly DOWNLOAD_RAMP_UP_FRACTION = 0.5;
  private static readonly UPLOAD_BYTES = 5_000_000;
  private static readonly PING_ATTEMPTS = 3;
  private static readonly SPEED_ATTEMPTS = 3;

  private readonly logger = new Logger(CloudflareSpeedtestProvider.name);

  public async run(): Promise<SnapshotData | null> {
    const signal = AbortSignal.timeout(CloudflareSpeedtestProvider.EXECUTION_TIMEOUT_MS);

    try {
      // Warm up the connection so TLS setup does not inflate ping samples.
      await this.measureRequest(`/__down?bytes=${CloudflareSpeedtestProvider.WARMUP_BYTES}`, signal);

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

    return median(samples);
  }

  private async measureDownloadSpeed(signal: AbortSignal): Promise<number> {
    const samples = await Promise.all(
      Array.from({ length: CloudflareSpeedtestProvider.DOWNLOAD_STREAMS }, () => this.measureDownloadStream(signal)),
    );

    return samples.reduce((total, sample) => total + sample, 0);
  }

  private async measureDownloadStream(signal: AbortSignal): Promise<number> {
    const url = `/__down?bytes=${CloudflareSpeedtestProvider.DOWNLOAD_BYTES}`;
    const response = await fetch(`${CloudflareSpeedtestProvider.BASE_URL}${url}`, { signal });

    if (!response.ok) {
      throw new Error(`Cloudflare responded with HTTP ${response.status}`);
    }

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

    return median(samples);
  }

  private async measureRequest(url: string, signal: AbortSignal, init?: RequestInit): Promise<Measurement> {
    const startedAt = performance.now();
    const response = await fetch(`${CloudflareSpeedtestProvider.BASE_URL}${url}`, { ...init, signal: signal });

    if (!response.ok) {
      throw new Error(`Cloudflare responded with HTTP ${response.status}`);
    }

    const responseAt = performance.now();
    const serverDuration = parseServerDuration(response);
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
}
