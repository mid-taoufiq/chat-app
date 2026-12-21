import { Injectable, InternalServerErrorException, Logger, UnauthorizedException } from '@nestjs/common'
import { DatabaseService } from '../database/database.service.ts'
import { UserInterface } from '../interfaces/user.interface.ts'

@Injectable()
export class MeService {
    constructor(private readonly database: DatabaseService) {}

    private logger = new Logger(MeService.name)

    async getMe(user_id: string) {
        try {
            const [user] = await this.database.query<Pick<UserInterface, 'user_id' | 'username' | 'user_avatar_url'>>(
                'SELECT user_id, username, user_avatar_url FROM users WHERE user_id = $1',
                [user_id]
            )
            if (!user)
                throw new UnauthorizedException('Invalid or expired session')
            return user
        } catch (error) {
            if (error instanceof UnauthorizedException)
                throw error
            this.logger.error('Error occurred while getting the current user:\n', error)
            throw new InternalServerErrorException('Something went wrong, try again later.')
        }
    }
}
