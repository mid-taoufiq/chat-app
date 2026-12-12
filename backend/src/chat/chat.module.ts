import { Module } from '@nestjs/common'
import { DatabaseModule } from '../database/database.module.ts'
import { ChatGateway } from './chat.gateway.ts'
import { ChatService } from './chat.service.ts'

@Module({
    imports: [DatabaseModule],
    providers: [ChatGateway, ChatService],
})
export class ChatModule {}
