import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { DatabaseModule } from '../database/database.module.ts'
import { RedisModule } from '../redis/redis.module.ts'
import { UploadsController } from './uploads.controller.ts'
import { UploadsService } from './uploads.service.ts'

@Module({
    imports: [DatabaseModule, RedisModule, JwtModule],
    controllers: [UploadsController],
    providers: [UploadsService],
    exports: [UploadsService]
})
export class UploadsModule {}
