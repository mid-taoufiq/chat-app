import { Module } from '@nestjs/common';
import { RedisService } from './redis.service.ts';
import { DatabaseModule } from '../database/database.module.ts';

@Module({
    imports: [DatabaseModule],
    providers: [RedisService],
    exports: [RedisService]
})
export class RedisModule {}
