import { ForbiddenException, HttpException, Injectable, InternalServerErrorException, Logger } from '@nestjs/common'
import { WsException } from '@nestjs/websockets'
import { randomBytes } from 'node:crypto'
import { DatabaseService } from '../database/database.service.ts'
import { RedisService } from '../redis/redis.service.ts'
import { ChannelMemberInterface } from '../interfaces/channel-member.interface.ts'
import { ChannelInviteInterface } from '../interfaces/channel-invite.interface.ts'
import { ChannelInterface } from '../interfaces/channel.interface.ts'
import { JoinChannelValidator } from './dto/join-channel.dto.ts'
import { CreateInviteValidator } from './dto/create-invite.dto.ts'
import { CreateChannelValidator } from './dto/create-channel.dto.ts'
import { CreateDirectMessageValidator } from './dto/create-direct-message.dto.ts'

@Injectable()
export class ChannelService {
    constructor(
        private readonly database: DatabaseService,
        private readonly redis: RedisService
    ) {}

    private logger = new Logger(ChannelService.name)

    async getUserChannels(user_id: string) {
        const rows = await this.database.query<Pick<ChannelMemberInterface, "channel_id">>(
            "SELECT channel_id FROM channel_members WHERE user_id = $1",
            [user_id]
        )
        return rows
    }

    async searchChannelsService(query: string, user_id: string) {
        try {
            const rows = await this.database.query<Pick<ChannelInterface, "channel_id" | "channel_type" | "name" | "description" | "channel_avatar_url">>(
                `SELECT channel_id, channel_type, name, description, channel_avatar_url
                FROM channels
                WHERE LOWER(name) LIKE LOWER($1)
                AND channel_type = 'public_channel'
                ORDER BY LOWER(name), created_at
                LIMIT 10`,
                [`%${query}%`, user_id]
            )
            return rows
        } catch(error) {
            this.logger.error("Search channels failed", error)
            throw new InternalServerErrorException("Something went wrong, try again later.")
        }
    }

    async listMyChannelsService(user_id: string) {
        try {
            const rows = await this.database.query<Pick<ChannelInterface, "channel_id" | "channel_type" | "name" | "description" | "channel_avatar_url">>(
                `SELECT
                    channels.channel_id,
                    channels.channel_type,
                    COALESCE(channels.name, (
                        SELECT users.username
                        FROM channel_members AS other
                        JOIN users ON users.user_id = other.user_id
                        WHERE other.channel_id = channels.channel_id AND other.user_id <> $1
                        LIMIT 1
                    )) AS name,
                    channels.description,
                    channels.channel_avatar_url
                FROM channel_members
                JOIN channels ON channels.channel_id = channel_members.channel_id
                WHERE channel_members.user_id = $1
                ORDER BY channels.channel_type = 'direct_message', LOWER(COALESCE(channels.name, '')), channels.created_at`,
                [user_id]
            )
            return rows
        } catch(error) {
            this.logger.error("List channels failed", error)
            throw new InternalServerErrorException("Something went wrong, try again later.")
        }
    }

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

    async createChannelService(dto: CreateChannelValidator, user_id: string) {
        try {
            const [channel] = await this.database.query<Pick<ChannelMemberInterface, "channel_id">>(
                `INSERT INTO channels (channel_type, name, description, owner_id)
                VALUES ($1, $2, $3, $4)
                RETURNING channel_id`,
                [dto.channel_type, dto.name, dto.description ?? null, user_id]
            )
            if (!channel)
                throw new ForbiddenException("Channel name already exists")
            await this.database.query(
                `INSERT INTO channel_members (channel_id, user_id)
                VALUES ($1, $2)`,
                [channel.channel_id, user_id]
            )
            return channel
        } catch(error) {
            if (error instanceof HttpException)
                throw error
            this.logger.error("Create channel failed", error)
            throw new InternalServerErrorException("Something went wrong, try again later.")
        }
    }

    async createDirectMessageService(dto: CreateDirectMessageValidator, user_id: string) {
        try {
            const [channel] = await this.database.query<Pick<ChannelMemberInterface, "channel_id">>(
                `INSERT INTO channels (channel_type)
                VALUES ('direct_message')
                RETURNING channel_id`
            )
            await this.database.query(
                `INSERT INTO channel_members (channel_id, user_id)
                VALUES ($1, $2), ($1, $3)`,
                [channel.channel_id, user_id, dto.user_id]
            )
            return channel
        } catch(error) {
            if (error instanceof HttpException)
                throw error
            this.logger.error("Create direct message failed", error)
            throw new InternalServerErrorException("Something went wrong, try again later.")
        }
    }

    async joinPublicChannelService(dto: JoinChannelValidator, user_id: string) {
        try {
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
            await this.redis.del(`channel_id:${channel_id}:members`)
        } catch(error) {
            this.logger.warn("Couldn't clear the channel members cache", error)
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
