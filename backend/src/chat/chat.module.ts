import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { DatabaseModule } from '../database/database.module.ts'
import { RedisModule } from '../redis/redis.module.ts'
import { ChatGateway } from './chat.gateway.ts'
import { MessageService } from './message.service.ts'
import { ChannelService } from './channel.service.ts'
import { ChatController } from './chat.controller.ts'
import { WsAuthMiddleware } from '../middlewares/ws-auth.middleware.ts'
import { ConfigService } from '@nestjs/config';

@Module({
    imports: [
        DatabaseModule,
        RedisModule,
        JwtModule.registerAsync({
            inject: [ConfigService],
            useFactory: (config: ConfigService) => ({
                secret: config.getOrThrow<string>('JWT_SECRET'),
                signOptions: { expiresIn: '1d' },
            }),
        }),
    ],
    exports: [ChatGateway],
    controllers: [ChatController],
    providers: [ChatGateway, MessageService, ChannelService, WsAuthMiddleware],
})
export class ChatModule {}
