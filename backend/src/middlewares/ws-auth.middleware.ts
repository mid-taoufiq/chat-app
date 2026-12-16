import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import type { Socket } from 'socket.io'
import { DatabaseService } from '../database/database.service.ts'
import { RedisService } from '../redis/redis.service.ts'
import { PayloadInterface } from '../interfaces/payload.interface.ts'
import { BlacklistedTokenInterface } from '../interfaces/blacklisted-token.interface.ts'

// socket.io middleware: runs once per connection attempt, before handleConnection.
// Calling next(error) refuses the connection; the client gets a 'connect_error' event.
@Injectable()
export class WsAuthMiddleware {
    constructor(
        private readonly jwtService: JwtService,
        private readonly databaseService: DatabaseService,
        private readonly redisService: RedisService,
        private readonly configService: ConfigService
    ) {}

    private logger = new Logger(WsAuthMiddleware.name)

    async use(socket: Socket, next: (error?: Error) => void) {
        const token = this.getCookie(socket.handshake.headers.cookie, 'access_token')
        if (!token)
            return next(new Error('Invalid or expired session'))

        let payload: PayloadInterface
        try {
            payload = await this.jwtService.verifyAsync<PayloadInterface>(token, {
                secret: this.configService.getOrThrow<string>('JWT_SECRET'),
            })
        } catch {
            return next(new Error('Invalid or expired token'))
        }

        let isBlacklisted: boolean
        try {
            isBlacklisted = await this.redisService.isBlacklisted(token)
        } catch (error) {
            this.logger.error('Error while checking blacklisting token in redis. Switching to database:\n', error)
            try {
                const rows = await this.databaseService.query<Pick<BlacklistedTokenInterface, 'token'>>('SELECT token FROM blacklisted_tokens WHERE token = $1', [token])
                isBlacklisted = rows.length > 0
            } catch (error) {
                this.logger.error('Error occurred while checking token in database:\n', error)
                return next(new Error('Something went wrong, try again later.'))
            }
        }
        if (isBlacklisted)
            return next(new Error('Invalid or expired session'))

        socket.data.user = payload
        next()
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
