import { ConflictException, HttpException, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.ts';
import bcrypt from "bcrypt"
import { RegisterValidator } from './DTO/register.dto.ts';

@Injectable()
export class RegisterService {
    constructor(private readonly database: DatabaseService) {}

    private logger = new Logger()

    async RegisterUsers(dto: RegisterValidator) {
        try {
            const usernameRows = await this.database.query<{ username: string }>(
                'SELECT username FROM users WHERE username = $1',
                [dto.username]
            )
            if (usernameRows[0])
                throw new ConflictException('Username already exist.')
            const emailRows = await this.database.query<{ username: string }>(
                'SELECT email FROM users WHERE email = $1',
                [dto.email]
            )
            if (emailRows[0])
                throw new ConflictException('Email already exist.')
            const hashedPassword = await bcrypt.hash(dto.password, 12);
            await this.database.query(
                'INSERT INTO users (username, email, password) VALUES ($1, $2, $3)',
                [dto.username, dto.email, hashedPassword]
            )
            return { message: "User registered successfully" }
        } catch(error) {
            if (error instanceof HttpException)
                throw error
            this.logger.error(error)
            throw new InternalServerErrorException('Something went wrong, try again later.')
        }
    }
}
