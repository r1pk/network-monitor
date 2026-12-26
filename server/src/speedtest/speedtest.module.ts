import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { SnapshotModule } from '../snapshot/snapshot.module';
import { OoklaSpeedtestProvider } from './provider/ookla-speedtest.provider';
import { SpeedtestProvider } from './provider/speedtest-provider';
import { SpeedtestScheduler } from './scheduler/speedtest.scheduler';
import config from './speedtest.config';

@Module({
  imports: [ConfigModule.forFeature(config), SnapshotModule],
  providers: [
    SpeedtestScheduler,
    OoklaSpeedtestProvider,
    {
      provide: SpeedtestProvider,
      useExisting: OoklaSpeedtestProvider,
    },
  ],
})
export class SpeedtestModule {}
