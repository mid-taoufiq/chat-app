import { Body, Controller, Get, Post, Req, Res, UseGuards, UsePipes } from '@nestjs/common';
import type { Request, Response } from 'express';
import { LoginService } from './login.service.ts';
import { LoginValidator } from './DTO/login.dto.ts';
import { RegisterService } from './registerService.ts';
import { RegisterValidator } from './DTO/register.dto.ts';
import { Token } from '../decoratores/token.decorator.ts';
import { LogoutService } from './logout.service.ts';
import { AuthGuard } from '../guards/jwt.guard.ts';
import { ThrottlerGuard } from '@nestjs/throttler';
import { User } from '../decoratores/user.decorator.ts';
import type { PayloadInterface } from '../interfaces/payload.interface.ts';
import { GoogleService } from './google.service.ts';
import { HttpValidationPipe } from '../pipes/validation.pipes.ts';

@UsePipes(HttpValidationPipe)
@Controller('authentication')
export class AuthenticationController {
	constructor(
		private readonly loginService: LoginService,
		private readonly registerService: RegisterService,
		private readonly logoutService: LogoutService,
		private readonly googleService: GoogleService
	) {}

	@Get("verify")
	@UseGuards(AuthGuard)
	@UseGuards(ThrottlerGuard)
	verify(@Token() token: string) {
		return { message: "Token is valid" }
	}

	@Post('login')
	@UseGuards(ThrottlerGuard)
	login(@Body() dto: LoginValidator, @Res() response: Response) {
		return this.loginService.login(dto, response)
	}

	@Post('register')
	@UseGuards(ThrottlerGuard)
	register(@Body() dto: RegisterValidator) {
		return this.registerService.Register(dto)
	}

	@Post('logout')
	@UseGuards(AuthGuard)
	@UseGuards(ThrottlerGuard)
	logout(@Token() token: string, @User() user: PayloadInterface, @Res() response: Response) {
		return this.logoutService.logout(token, response, user)
	}

	@Get('google')
	@UseGuards(ThrottlerGuard)
	googleLogin(@Res() response: Response) {
		return this.googleService.redirectToGoogle(response)
	}

	@Get('google/callback')
	@UseGuards(ThrottlerGuard)
	googleCallback(@Req() request: Request, @Res() response: Response) {
		return this.googleService.handleCallback(request, response)
	}
}
