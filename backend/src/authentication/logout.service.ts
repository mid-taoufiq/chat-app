import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common'
import { DatabaseService } from '../database/database.service.ts'
import { RedisService } from '../redis/redis.service.ts'
import { Response } from 'express'
import { PayloadInterface } from '../interfaces/payload.interface.ts'
import { JwtService } from '@nestjs/jwt'

@Injectable()
export class LogoutService {
    private readonly logger = new Logger(LogoutService.name)

    constructor(
        private readonly databaseService: DatabaseService,
        private readonly redisService: RedisService,
        private readonly jwtService: JwtService
    ) {}

    async logout(token: string, response: Response){
        try {
            response.clearCookie('access_token', {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'strict',
            })
            
            if (token) {
                let payload: PayloadInterface | null = null
                try {
                    payload = await this.jwtService.verifyAsync(token, {
                        secret: process.env.JWT_SECRET,
                    })
                } catch (error) {
                    this.logger.error('Error occurred while verifying JWT:\n', error)
                }
                
                const exp = payload ? payload.exp : Math.floor(Date.now() / 1000) + 3600
                await this.databaseService.query(
                    `INSERT INTO blacklisted_tokens (token, expired_at)
                     VALUES ($1, to_timestamp($2))
                     ON CONFLICT (token) DO NOTHING`,
                    [token, exp],
                )
                try {
                    await this.redisService.blacklist(token, exp)
                } catch (error) {
                    this.logger.error(`Redis blacklist failed:\n`, error)
                }
            }
            return response.status(200).json({ message: 'Logged out successfully' })
        } catch(error: any) {
            if (error.code === '23505') {
                this.logger.warn('Token already blacklisted, ignoring.')
                return response.status(200).json({ message: 'Logged out successfully' })
            }
            this.logger.error('Error occurred while logging out user:\n', error)
            throw new InternalServerErrorException('Something went wrong, try again later.')
        }
    }
}