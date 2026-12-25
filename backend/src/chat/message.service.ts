import { BadRequestException, ForbiddenException, HttpException, Injectable, InternalServerErrorException, Logger } from '@nestjs/common'
import { WsException } from '@nestjs/websockets'
import { DatabaseService } from '../database/database.service.ts'
import { MessageInterface } from '../interfaces/message.interface.ts'
import { GetMessagesValidator, SendMessageValidator, DeleteMessageValidator, EditMessageValidator } from './dto/message.dto.ts'
import { ChannelMemberInterface } from '../interfaces/channel-member.interface.ts'
import { RedisService } from '../redis/redis.service.ts'

@Injectable()
export class MessageService {
    constructor(
        private readonly database: DatabaseService,
        private readonly redis: RedisService,
    ) {}

    private logger = new Logger(MessageService.name)


    async isMember(channel_id: string, user_id: string) {
        try {
            const results = await this.redis.multi().sismember(`channel_id:${channel_id}:members`, user_id).exists(`channel_id:${channel_id}:members`).exec()
            if (!results)
                throw new Error("Redis transaction failed")
            const [isMemberError, isMember] = results[0]
            const [existsError, exists] = results[1]
            if (isMemberError || existsError)
                throw isMemberError ?? existsError
            if (isMember)
                return true
            else if (exists)
                return false
            else {
                await this.redis.loadchannel(channel_id)
                const isMemberNow = await this.redis.sismember(`channel_id:${channel_id}:members`, user_id)
                return !!isMemberNow
            }
        } catch(error) {
            this.logger.warn("isMember check fail. Switching to database", error)
            const [member] = await this.database.query<Pick<ChannelMemberInterface, "user_id">>(
                "SELECT user_id FROM channel_members WHERE channel_id = $1 AND user_id = $2",
                [channel_id, user_id]
            )
            if (!member)
                return false
            return true
        }
    }

    async getMessagesService(dto: GetMessagesValidator, user_id: string) {
        try {
            const PAGE_SIZE = 50
            if (dto.before && dto.after)
                throw new BadRequestException("Before and after can't be used together.")
            if (!(await this.isMember(dto.channel_id, user_id)))
                throw new ForbiddenException("You are not a member of this channel")
            const rows = dto.after ? 
                    await this.database.query<MessageInterface & { username: string, user_avatar_url: string | null }>(
                        "SELECT messages.*, users.username, users.user_avatar_url FROM messages JOIN users ON users.user_id = messages.user_id WHERE messages.channel_id = $1 AND messages.message_id > $2 ORDER BY messages.message_id ASC LIMIT $3",
                        [dto.channel_id, dto.after, PAGE_SIZE + 1]
                    )
                :
                    await this.database.query<MessageInterface & { username: string, user_avatar_url: string | null }>(
                        "SELECT messages.*, users.username, users.user_avatar_url FROM messages JOIN users ON users.user_id = messages.user_id WHERE messages.channel_id = $1 AND ($2::uuid IS NULL OR messages.message_id < $2) ORDER BY messages.message_id DESC LIMIT $3",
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
            if (!(await this.isMember(dto.channel_id, user_id)))
                throw new WsException("You are not a member of this channel")
            const [message] = await this.database.query<MessageInterface & { username: string, user_avatar_url: string | null }>(
                `WITH inserted AS (INSERT INTO messages (channel_id, user_id, content) VALUES ($1, $2, $3) RETURNING *)
                SELECT inserted.*, users.username, users.user_avatar_url FROM inserted JOIN users ON users.user_id = inserted.user_id`,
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
            if (!(await this.isMember(dto.channel_id, user_id)))
                throw new WsException("You are not a member of this channel")
            const [row] = await this.database.query<Pick<MessageInterface, "message_id" | "channel_id">>(
                `UPDATE messages SET deleted = true, content = NULL
                WHERE message_id = $1 AND user_id = $2 AND channel_id = $3 AND deleted = false
                RETURNING message_id, channel_id`,
                [dto.message_id, user_id, dto.channel_id]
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
            if (!(await this.isMember(dto.channel_id, user_id)))
                throw new WsException("You are not a member of this channel")
            const [row] = await this.database.query<Pick<MessageInterface, "message_id" | "channel_id" | "content">>(
                `UPDATE messages SET edited = true, content = $1
                WHERE content IS DISTINCT FROM $1 AND message_id = $2 AND user_id = $3 AND channel_id = $4 AND deleted = false
                RETURNING message_id, channel_id, content`,
                [dto.content, dto.message_id, user_id, dto.channel_id]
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
