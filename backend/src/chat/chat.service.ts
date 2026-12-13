import { Injectable, Logger } from '@nestjs/common'
import { DatabaseService } from '../database/database.service.ts';
import { SendMessageValidator } from './DTO/send-message.dto.ts';
import { WsException } from '@nestjs/websockets';

@Injectable()
export class ChatService {
    constructor(
        private readonly database: DatabaseService
    ) {}

    private logger = new Logger(ChatService.name)

    async sendMessageService(dto: SendMessageValidator, user_id: string) {
        try {
            const [message] = await this.database.query(
                "INSERT INTO messages (channel_id, user_id, content) VALUES ($1, $2, $3) RETURNING *",
                [dto.channel_id, user_id, dto.content]
            )
            return message
        } catch(error) {
            this.logger.error("Sending message failed", error)
            throw new WsException("Something went wrong, try again later.")
        }
    }

}
