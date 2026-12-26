import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';

import { CronJob } from 'cron';

import { SnapshotService } from '../../snapshot/service/snapshot.service';
import { SpeedtestProvider } from '../provider/speedtest-provider';
import configuration from '../speedtest.config';

@Injectable()
export class SpeedtestScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(SpeedtestScheduler.name);

  constructor(
    private readonly snapshotService: SnapshotService,
    private readonly speedtestProvider: SpeedtestProvider,
    private readonly schedulerRegistry: SchedulerRegistry,
    @Inject(configuration.KEY)
    private readonly config: ConfigType<typeof configuration>,
  ) {}

  public onApplicationBootstrap(): void {
    this.schedulerRegistry.addCronJob(
      'speedtest',
      CronJob.from({
        cronTime: this.config.cron,
        onTick: () => void this.run(),
        start: true,
      }),
    );
  }

  async run(): Promise<void> {
    try {
      const result = await this.speedtestProvider.run();

      await this.snapshotService.create(
        result ?? {
          provider: this.config.provider,
          download: null,
          upload: null,
          ping: null,
          loss: null,
          host: null,
          url: null,
        },
      );
    } catch (error) {
      this.logger.error('Failed to execute scheduled speedtest', error);
    }
  }
}
