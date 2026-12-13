import { BadRequestException, Injectable, InternalServerErrorException, Logger } from '@nestjs/common'
import { DatabaseService } from '../database/database.service.ts';
import { SendMessageValidator } from './DTO/send-message.dto.ts';
import { WsException } from '@nestjs/websockets';
import { GetMessagesValidator } from './DTO/get-messages.dto.ts';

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

    async getMessagesService(dto: GetMessagesValidator) {
        if (dto.before && dto.after)
            throw new BadRequestException("Before and after can't be used together.")
        try {
            const messages = dto.after
                ? await this.database.query(
                    "SELECT * FROM messages WHERE channel_id = $1 AND message_id > $2 ORDER BY message_id ASC LIMIT 50",
                    [dto.channel_id, dto.after]
                )
                : await this.database.query(
                    "SELECT * FROM messages WHERE channel_id = $1 AND ($2 IS NULL OR message_id < $2) ORDER BY message_id DESC LIMIT 50",
                    [dto.channel_id, dto.before ?? null]
                )
            return messages
        } catch(error) {
            this.logger.error("Get messages failed", error)
            throw new InternalServerErrorException("Something went wrong, try again later.")
        }
    }

}
