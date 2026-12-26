import { Module } from '@nestjs/common';
import { ConfigModule, ConfigType } from '@nestjs/config';

import { SnapshotModule } from '../snapshot/snapshot.module';
import { CloudflareSpeedtestProvider } from './provider/cloudflare-speedtest.provider';
import { OoklaSpeedtestProvider } from './provider/ookla-speedtest.provider';
import { SpeedtestProvider } from './provider/speedtest-provider';
import { SpeedtestScheduler } from './scheduler/speedtest.scheduler';
import config from './speedtest.config';

@Module({
  imports: [ConfigModule.forFeature(config), SnapshotModule],
  providers: [
    SpeedtestScheduler,
    OoklaSpeedtestProvider,
    CloudflareSpeedtestProvider,
    {
      provide: SpeedtestProvider,
      inject: [config.KEY, OoklaSpeedtestProvider, CloudflareSpeedtestProvider],
      useFactory: (
        speedtestConfig: ConfigType<typeof config>,
        ooklaSpeedtest: OoklaSpeedtestProvider,
        cloudflareSpeedtest: CloudflareSpeedtestProvider,
      ): SpeedtestProvider => {
        if (speedtestConfig.provider === 'cloudflare') {
          return cloudflareSpeedtest;
        }

        return ooklaSpeedtest;
      },
    },
  ],
})
export class SpeedtestModule {}
