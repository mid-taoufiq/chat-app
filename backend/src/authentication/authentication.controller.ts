import { Body, Controller, Post, Res, UsePipes, ValidationPipe } from '@nestjs/common';
import type { Response } from 'express';
import { LoginService } from './login.service.ts';
import { LoginValidator } from './DTO/login.dto.ts';
import { RegisterService } from './registerService.ts';
import { RegisterValidator } from './DTO/register.dto.ts';
import { Token } from '../decoratores/token.decorator.ts';
import { LogoutService } from './logout.service.ts';

@Controller('authentication')
export class AuthenticationController {
	constructor(
		private readonly loginService: LoginService,
		private readonly registerService: RegisterService,
		private readonly logoutService: LogoutService
	) {}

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
