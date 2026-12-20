import { Injectable, Logger, OnModuleInit } from '@nestjs/common'
import { Redis } from 'ioredis'
import { DatabaseService } from '../database/database.service.ts'
import { ConfigService } from '@nestjs/config';
import { BlacklistedTokenInterface } from '../interfaces/blacklisted-token.interface.ts'
import { ChannelMemberInterface } from '../interfaces/channel-member.interface.ts';

@Injectable()
export class RedisService extends Redis implements OnModuleInit {
    constructor(
        private readonly database: DatabaseService,
        config: ConfigService
    ) {
        super({
            host: config.get<string>('REDIS_HOST', 'localhost'),
            port: config.get<number>('REDIS_PORT', 6379),
            password: config.getOrThrow<string>('REDIS_PASSWORD'),
            enableOfflineQueue: false,
        });
    }
    
    private logger = new Logger(RedisService.name)
    private loading_channels = new Map<string, Promise<void>>()

    async onModuleInit() {
        this.on('connect', () => this.logger.log('Redis connected'))
        this.on('error', (err) => this.logger.error(`Redis error: ${err.message}`))
        this.on('reconnecting', () => this.logger.warn('Redis reconnecting...'))
        this.on('ready', async () => {
            this.logger.log('Redis ready')
            await this.getBlacklistedTokens()
        })
    }

    async onModuleDestroy() {
        await this.quit()
    }

    private async getBlacklistedTokens(){
        try {
            const rows = await this.database.query<BlacklistedTokenInterface>("SELECT token, expired_at FROM blacklisted_tokens WHERE expired_at > NOW()")
            if (rows.length === 0)
                return
        
            const pipeline = this.pipeline()
            for (const row of rows) {
                const exp = Math.floor(new Date(row.expired_at).getTime() / 1000)
                pipeline.set(`blacklist:${row.token}`, 1, 'EXAT', exp)
            }
            const results = await pipeline.exec()
            const failed = results?.filter(([err]) => err).length ?? 0
            if (failed > 0)
                this.logger.error(`${failed}/${rows.length} blacklist entries failed to restore`)
        } catch (error) {
            this.logger.error('Restoring blacklisted tokens into Redis failed:\n', error)
        }
    }
    
    private async loadMembersintoRedis(channel_id: string) {
        const rows = await this.database.query<Pick<ChannelMemberInterface, 'user_id'>>(
            "SELECT user_id FROM channel_members WHERE channel_id = $1",
            [channel_id]
        )
        if (rows.length > 0) {
            const user_ids = rows.map(row => row.user_id)
            await this.multi().sadd(`channel_id:${channel_id}:members`, ...user_ids).expire(`channel_id:${channel_id}:members`, 600).exec()
        }
    }

    async loadchannel(channel_id: string) {
        const inProgress = this.loading_channels.get(channel_id)
        if (inProgress)
            return inProgress

        const promise = this.loadMembersintoRedis(channel_id)
        this.loading_channels.set(channel_id, promise)

        try {
            await promise
        } finally {
            this.loading_channels.delete(channel_id)
        }
    }

    async blacklist(token: string, exp: number) {
        if (exp <= Math.floor(Date.now() / 1000))
            return
        this.logger.log(`Blacklisting token: ${token}`)
        await this.set(`blacklist:${token}`, 1, 'EXAT', exp)
    }

    async isBlacklisted(token: string): Promise<boolean> {
        return (await this.exists(`blacklist:${token}`)) === 1
    }

}