import { HttpException, Injectable, InternalServerErrorException, Logger, UnauthorizedException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.ts';
import { LoginValidator } from './DTO/login.dto.ts';
import bcrypt from "bcrypt"

@Injectable()
export class LoginService {
    constructor(private readonly database: DatabaseService) {}

    private logger = new Logger()

    async loginUsers(dto: LoginValidator) {
        try {
            const rows = await this.database.query<{ id: number; username: string; password: string }>(
                'SELECT user_id, username, password FROM users WHERE username = $1',
                [dto.username]
            )
            const user = rows[0]
            if (!user || !await bcrypt.compare(dto.password, user.password))
                throw new UnauthorizedException('Username or password incorrect.')
            return { message: "User logged in successfully" }
        } catch(error: any) {
            if (error instanceof HttpException)
                throw error
            this.logger.error(error)
            throw new InternalServerErrorException('Something went wrong, try again later.')
        }
    }
}
