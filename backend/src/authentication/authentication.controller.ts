import { Body, Controller, Get, Post, Req, Res, UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import type { Response } from 'express';
import { LoginService } from './login.service.ts';
import { LoginValidator } from './DTO/login.dto.ts';
import { RegisterService } from './registerService.ts';
import { RegisterValidator } from './DTO/register.dto.ts';
import { Token } from '../decoratores/token.decorator.ts';
import { LogoutService } from './logout.service.ts';
import { AuthGuard } from '../guards/jwt.guard.ts';

@Controller('authentication')
export class AuthenticationController {
	constructor(
		private readonly loginService: LoginService,
		private readonly registerService: RegisterService,
		private readonly logoutService: LogoutService
	) {}

	@Get("verify")
	@UseGuards(AuthGuard)
	verify(@Token() token: string) {
		return { message: "Token is valid" }
	}

	@Post('login')
	login(@Body() dto: LoginValidator, @Res() response: Response) {
		return this.loginService.login(dto, response)
	}

	@Post('register')
	register(@Body() dto: RegisterValidator) {
		return this.registerService.Register(dto)
	}

	@Post('logout')
	logout(@Token() token: string, @Res() response: Response) {
		return this.logoutService.logout(token, response)
	}
}
