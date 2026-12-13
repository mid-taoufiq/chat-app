import { ConflictException, HttpException, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.ts';
import bcrypt from "bcrypt"
import { RegisterValidator } from './DTO/register.dto.ts';
import { UserInterface } from '../interfaces/user.interface.ts';

@Injectable()
export class RegisterService {
    constructor(
        private readonly database: DatabaseService
    ) {}

    private logger = new Logger(RegisterService.name)

    async Register(dto: RegisterValidator) {
        try {
            const email = dto.email.trim().toLowerCase()
            const existing = await this.database.query<Pick<UserInterface, 'username' | 'email'>>(
                'SELECT username, email FROM users WHERE username = $1 OR email = $2',
                [dto.username, email]
            )
            if (existing.some(row => row.username === dto.username))
                throw new ConflictException('Username already exist.')
            if (existing.some(row => row.email === email))
                throw new ConflictException('Email already in use.')
            const hashedPassword = await bcrypt.hash(dto.password, 12);
            await this.database.query(
                'INSERT INTO users (username, email, password) VALUES ($1, $2, $3)',
                [dto.username, email, hashedPassword]
            )
            return { message: "User registered successfully" }
        } catch(error: any) {
            if (error instanceof HttpException)
                throw error
            // Another request registered the same username or email in the meantime
            if (error.code === '23505')
                throw new ConflictException(error.constraint === 'users_email_key'
                    ? 'Email already in use.' : 'Username already exist.')
            this.logger.error('Error occurred while registering user:\n', error)
            throw new InternalServerErrorException('Something went wrong, try again later.')
        }
    }
}
