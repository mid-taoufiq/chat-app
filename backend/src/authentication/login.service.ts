import { HttpException, Injectable, InternalServerErrorException, Logger, UnauthorizedException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.ts';
import { LoginValidator } from './DTO/login.dto.ts';
import { Response } from 'express';
import { JwtService } from '@nestjs/jwt';
import bcrypt from "bcrypt"

@Injectable()
export class LoginService {
    constructor(
        private readonly database: DatabaseService,
        private readonly jwtService: JwtService
    ) {}

    private logger = new Logger()

    async login(dto: LoginValidator, response: Response) {
        try {
            // Usernames can't contain '@', so an '@' means the user typed their email
            const byEmail = dto.username.includes('@')
            const rows = await this.database.query<{ user_id: number; username: string; password: string | null }>(
                byEmail
                    ? 'SELECT user_id, username, password FROM users WHERE email = $1'
                    : 'SELECT user_id, username, password FROM users WHERE username = $1',
                [byEmail ? dto.username.trim().toLowerCase() : dto.username]
            )
            const user = rows[0]
            // Google-only accounts have no password and can't use this login
            if (!user || !user.password || !await bcrypt.compare(dto.password, user.password))
                throw new UnauthorizedException('Username, email or password incorrect.')
            const token = await this.jwtService.signAsync({
                user_id: user.user_id
            })
            response.cookie('access_token', token, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'strict',
                maxAge: 24 * 60 * 60 * 1000
            })
            return response.status(200).json({ message: "User logged in successfully" })
        } catch(error) {
            if (error instanceof HttpException)
                throw error
            this.logger.error('Error occurred while logging in user:\n', error)
            throw new InternalServerErrorException('Something went wrong, try again later.')
        }
    }
}
