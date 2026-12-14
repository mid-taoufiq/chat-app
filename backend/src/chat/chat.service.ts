import { BadRequestException, ForbiddenException, HttpException, Injectable, InternalServerErrorException, Logger } from '@nestjs/common'
import { DatabaseService } from '../database/database.service.ts';
import { SendMessageValidator } from './dto/send-message.dto.ts';
import { WsException } from '@nestjs/websockets';
import { GetMessagesValidator } from './dto/get-messages.dto.ts';
import { DeleteMessageValidator } from './dto/delete-message.dto.ts';
import { MessageInterface } from '../interfaces/message.interface.ts';
import { EditMessageValidator } from './dto/edit-message.dto.ts';
import { RedisService } from '../redis/redis.service.ts';
import { ChannelMemberInterface } from '../interfaces/channel-member.interface.ts';
import { PayloadInterface } from '../interfaces/payload.interface.ts';

@Injectable()
export class ChatService {
    constructor(
        private readonly database: DatabaseService,
        private readonly redisService: RedisService
    ) {}

    private logger = new Logger(ChatService.name)
    
    async getMessagesService(dto: GetMessagesValidator, user_id: string) {
        try {
            const PAGE_SIZE = 50
            if (dto.before && dto.after)
                throw new BadRequestException("Before and after can't be used together.")
            const [member] = await this.database.query<Pick<ChannelMemberInterface, "user_id">>(
                "SELECT user_id FROM channel_members WHERE channel_id = $1 AND user_id = $2",
                [dto.channel_id, user_id]
            )
            if (!member)
                throw new ForbiddenException("You are not a member of this channel")
            const rows = dto.after
                ? await this.database.query<MessageInterface>(
                    "SELECT * FROM messages WHERE channel_id = $1 AND message_id > $2 ORDER BY message_id ASC LIMIT $3",
                    [dto.channel_id, dto.after, PAGE_SIZE + 1]
                )
                : await this.database.query<MessageInterface>(
                    "SELECT * FROM messages WHERE channel_id = $1 AND ($2::uuid IS NULL OR message_id < $2) ORDER BY message_id DESC LIMIT $3",
                    [dto.channel_id, dto.before ?? null, PAGE_SIZE + 1]
                )
            const thereIsMore = rows.length > PAGE_SIZE
            const messages = thereIsMore ? rows.slice(0, PAGE_SIZE) : rows
            return { messages, thereIsMore }
        } catch(error) {
            if (error instanceof HttpException)
                throw error
            this.logger.error("Get messages failed", error)
            throw new InternalServerErrorException("Something went wrong, try again later.")
        }
    }

    async sendMessageService(dto: SendMessageValidator, user_id: string) {
        try {
            const [member] = await this.database.query<Pick<ChannelMemberInterface, "user_id">>(
                "SELECT user_id FROM channel_members WHERE channel_id = $1 AND user_id = $2",
                [dto.channel_id, user_id]
            )
            if (!member)
                throw new WsException("You are not a member of this channel")
            const [message] = await this.database.query<MessageInterface>(
                "INSERT INTO messages (channel_id, user_id, content) VALUES ($1, $2, $3) RETURNING *",
                [dto.channel_id, user_id, dto.content]
            )
            return message
        } catch(error) {
            if (error instanceof WsException)
                throw error
            this.logger.error("Sending message failed", error)
            throw new WsException("Something went wrong, try again later.")
        }
    }

    async deleteMessageService(dto: DeleteMessageValidator, user_id: string) {
        try {
            const [row] = await this.database.query<Pick<MessageInterface, "message_id" | "channel_id">>(
                "UPDATE messages SET deleted = true, content = NULL WHERE message_id = $1 AND user_id = $2 AND deleted = false RETURNING message_id, channel_id",
                [dto.message_id, user_id]
            )
            if (!row)
                throw new WsException("Message couldn't be deleted")
            return row
        } catch(error) {
            if (error instanceof WsException)
                throw error
            this.logger.error("Delete message failed", error)
            throw new WsException("Something went wrong, try again later.")
        }
    }

    async editMessageService(dto: EditMessageValidator, user_id: string) {
        try {
            const [row] = await this.database.query<Pick<MessageInterface, "message_id" | "channel_id" | "content">>(
                "UPDATE messages SET edited = true, content = $1 WHERE content IS DISTINCT FROM $1 AND message_id = $2 AND user_id = $3 AND deleted = false RETURNING message_id, channel_id, content",
                [dto.content, dto.message_id, user_id]
            )
            if (!row)
                throw new WsException("Message couldn't be edited")
            return row
        } catch(error) {
            if (error instanceof WsException)
                throw error
            this.logger.error("Edit message failed", error)
            throw new WsException("Something went wrong, try again later.")
        }
    }
}
