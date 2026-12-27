import { registerAs } from '@nestjs/config';
import { CronExpression } from '@nestjs/schedule';

export default registerAs('speedtest', () => {
  const provider = process.env.SPEEDTEST_PROVIDER ?? 'ookla';

  if (provider !== 'ookla' && provider !== 'cloudflare') {
    throw new Error(`Invalid SPEEDTEST_PROVIDER: ${provider} (expected "ookla" or "cloudflare")`);
  }

  const bytes = {
    download: Number(process.env.SPEEDTEST_DOWNLOAD_BYTES || 7_000_000),
    upload: Number(process.env.SPEEDTEST_UPLOAD_BYTES || 8_000_000),
  };

  if (!Number.isSafeInteger(bytes.download) || bytes.download <= 0) {
    throw new Error(
      `Invalid SPEEDTEST_DOWNLOAD_BYTES: ${process.env.SPEEDTEST_DOWNLOAD_BYTES} (expected a positive integer)`,
    );
  }

  if (!Number.isSafeInteger(bytes.upload) || bytes.upload <= 0) {
    throw new Error(
      `Invalid SPEEDTEST_UPLOAD_BYTES: ${process.env.SPEEDTEST_UPLOAD_BYTES} (expected a positive integer)`,
    );
  }

  return {
    cron: process.env.SPEEDTEST_CRON_EXPRESSION ?? CronExpression.EVERY_30_MINUTES,
    arguments: process.env.SPEEDTEST_CLI_ARGS,
    provider: provider,
    bytes: bytes,
  };
});
