import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../database/database.service.ts';
import { RedisService } from '../redis/redis.service.ts';

@Injectable()
export class AuthGuard implements CanActivate {
    constructor(
        private readonly jwtService: JwtService,
        private readonly databaseService: DatabaseService,
        private readonly redisService: RedisService
    ) {}

    private logger = new Logger()

    async canActivate(context: ExecutionContext) {
        try {
            const request = context.switchToHttp().getRequest()
            const token = request.cookies?.access_token
            if (!token) {
                throw new UnauthorizedException('Invalid or expired session')
            }
            
            try {
                request['user'] = await this.jwtService.verifyAsync(token, {
                    secret: process.env.JWT_SECRET,
                })
            } catch {
                throw new UnauthorizedException('Invalid or expired token')
            }

            let isBlacklisted: boolean = false
            try {
                isBlacklisted = await this.redisService.isBlacklisted(token)
            } catch (error) {
                this.logger.error('Error occurred while blacklisting token in redis:\n', error)
                const rows = await this.databaseService.query("SELECT token FROM blacklisted_tokens WHERE token = $1", [token])
                isBlacklisted = rows.length > 0
            }
            if (isBlacklisted)
                throw new UnauthorizedException('Invalid or expired session')

            return true
        } catch (error) {
            if (error instanceof HttpException)
                throw error
            this.logger.error('Error occurred while validating JWT:\n', error)
            throw new InternalServerErrorException('Something went wrong, try again later.')
        }
    }
}