import { CanActivate, ExecutionContext, Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import { WsException } from '@nestjs/websockets'
import type { Socket } from 'socket.io'
import { DatabaseService } from '../database/database.service.ts'
import { RedisService } from '../redis/redis.service.ts'
import { PayloadInterface } from '../interfaces/payload.interface.ts'

@Injectable()
export class WsJwtGuard implements CanActivate {
    constructor(
        private readonly jwtService: JwtService,
        private readonly databaseService: DatabaseService,
        private readonly redisService: RedisService,
        private readonly configService: ConfigService
    ) {}

    private logger = new Logger(WsJwtGuard.name)

    async canActivate(context: ExecutionContext) {
        const client = context.switchToWs().getClient<Socket>()
        const token = this.getCookie(client.handshake.headers.cookie, 'access_token')
        if (!token)
            throw new WsException('Invalid or expired session')

        let payload: PayloadInterface
        try {
            payload = await this.jwtService.verifyAsync<PayloadInterface>(token, {
                secret: this.configService.getOrThrow<string>('JWT_SECRET'),
            })
        } catch {
            throw new WsException('Invalid or expired token')
        }

        let isBlacklisted: boolean
        try {
            isBlacklisted = await this.redisService.isBlacklisted(token)
        } catch (error) {
            this.logger.error('Error occurred while checking token in redis:\n', error)
            try {
                const rows = await this.databaseService.query('SELECT token FROM blacklisted_tokens WHERE token = $1', [token])
                isBlacklisted = rows.length > 0
            } catch (error) {
                this.logger.error('Error occurred while checking token in database:\n', error)
                throw new WsException('Something went wrong, try again later.')
            }
        }
        if (isBlacklisted)
            throw new WsException('Invalid or expired session')

        client.data.user = payload
        return true
    }

    private getCookie(header: string | undefined, name: string): string | undefined {
        for (const part of header?.split(';') ?? []) {
            const index = part.indexOf('=')
            if (index !== -1 && part.slice(0, index).trim() === name)
                return decodeURIComponent(part.slice(index + 1).trim())
        }
        return undefined
    }
}
