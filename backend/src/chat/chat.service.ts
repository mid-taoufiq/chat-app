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
import { JoinChannelValidator } from './dto/join-channel.dto.ts';
import { CreateInviteValidator } from './dto/create-invite.dto.ts';
import { ChannelInviteInterface } from '../interfaces/channel-invite.interface.ts';
import { randomBytes } from 'node:crypto';

@Injectable()
export class ChatService {
    constructor(
        private readonly database: DatabaseService,
        private readonly redis: RedisService
    ) {}

    private logger = new Logger(ChatService.name)

    async getUserChannels(user_id: string) {
        const rows = await this.database.query<Pick<ChannelMemberInterface, "channel_id">>(
            "SELECT channel_id FROM channel_members WHERE user_id = $1",
            [user_id]
        )
        return rows
    }

    private async isMember(channel_id: string, user_id: string) {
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
                    await this.database.query<MessageInterface>(
                        "SELECT * FROM messages WHERE channel_id = $1 AND message_id > $2 ORDER BY message_id ASC LIMIT $3",
                        [dto.channel_id, dto.after, PAGE_SIZE + 1]
                    )
                :
                    await this.database.query<MessageInterface>(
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
            if (!(await this.isMember(dto.channel_id, user_id)))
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

    async joinPublicChannelService(dto: JoinChannelValidator, user_id: string) {
        try {
            // inserts only if the channel exists and is public
            const rows = await this.database.query<Pick<ChannelMemberInterface, "channel_id">>(
                `INSERT INTO channel_members (channel_id, user_id)
                SELECT channel_id, $2 FROM channels
                WHERE channel_id = $1 AND channel_type = 'public_channel'
                ON CONFLICT (channel_id, user_id) DO NOTHING
                RETURNING channel_id`,
                [dto.channel_id, user_id]
            )
            return await this.afterJoin(rows.length > 0, dto.channel_id, user_id, "Channel not found")
        } catch(error) {
            if (error instanceof WsException)
                throw error
            this.logger.error("Join public channel failed", error)
            throw new WsException("Something went wrong, try again later.")
        }
    }

    async joinPrivateChannelService(dto: JoinChannelValidator, user_id: string) {
        try {
            if (!dto.invite_token)
                throw new WsException("Invalid or expired invite")
            const rows = await this.database.query<Pick<ChannelMemberInterface, "channel_id">>(
                `INSERT INTO channel_members (channel_id, user_id)
                SELECT channel_invites.channel_id, $2
                FROM channel_invites
                JOIN channels ON channels.channel_id = channel_invites.channel_id
                WHERE channel_invites.token = $3 AND channel_invites.channel_id = $1 AND channels.channel_type = 'private_channel' AND channel_invites.expires_at > NOW()
                ON CONFLICT (channel_id, user_id) DO NOTHING
                RETURNING channel_id`,
                [dto.channel_id, user_id, dto.invite_token]
            )
            return await this.afterJoin(rows.length > 0, dto.channel_id, user_id, "Invalid or expired invite")
        } catch(error) {
            if (error instanceof WsException)
                throw error
            this.logger.error("Join private channel failed", error)
            throw new WsException("Something went wrong, try again later.")
        }
    }

    private async afterJoin(inserted: boolean, channel_id: string, user_id: string, refusal: string) {
        if (!inserted) {
            const [member] = await this.database.query<Pick<ChannelMemberInterface, "user_id">>(
                "SELECT user_id FROM channel_members WHERE channel_id = $1 AND user_id = $2",
                [channel_id, user_id]
            )
            if (!member)
                throw new WsException(refusal)
            return { channel_id, joined: false }
        }
        try {
            const key = `channel_id:${channel_id}:members`
            if (await this.redis.exists(key))
                await this.redis.sadd(key, user_id)
        } catch(error) {
            this.logger.warn("Couldn't add the member to the channel members cache", error)
        }
        return { channel_id, joined: true }
    }

    async createInviteService(dto: CreateInviteValidator, user_id: string) {
        try {
            const token = randomBytes(32).toString('base64url')
            const [invite] = await this.database.query<Pick<ChannelInviteInterface, "token" | "expires_at">>(
                `INSERT INTO channel_invites (token, channel_id, created_by, expires_at)
                SELECT $1, channels.channel_id, $3, NOW() + INTERVAL '15 minutes'
                FROM channels
                JOIN channel_members ON channel_members.channel_id = channels.channel_id AND channel_members.user_id = $3
                WHERE channels.channel_id = $2 AND channels.channel_type = 'private_channel'
                RETURNING token, expires_at`,
                [token, dto.channel_id, user_id]
            )
            if (!invite)
                throw new ForbiddenException("You can't create an invite for this channel")
            return invite
        } catch(error) {
            if (error instanceof HttpException)
                throw error
            this.logger.error("Create invite failed", error)
            throw new InternalServerErrorException("Something went wrong, try again later.")
        }
    }
}
