import { registerAs } from '@nestjs/config';
import { CronExpression } from '@nestjs/schedule';

export default registerAs('speedtest', () => {
  const provider = process.env.SPEEDTEST_PROVIDER ?? 'ookla';

  if (provider !== 'ookla' && provider !== 'cloudflare') {
    throw new Error(`Invalid SPEEDTEST_PROVIDER: ${provider} (expected "ookla" or "cloudflare")`);
  }

  return {
    cron: process.env.SPEEDTEST_CRON_EXPRESSION ?? CronExpression.EVERY_30_MINUTES,
    arguments: process.env.SPEEDTEST_CLI_ARGS,
    provider: provider,
  };
});
