import { Body, Controller, Post, Res, UsePipes, ValidationPipe } from '@nestjs/common';
import type { Response } from 'express';
import { LoginService } from './Login.service.ts';
import { LoginValidator } from './DTO/login.dto.ts';
import { RegisterService } from './RegisterService.ts';
import { RegisterValidator } from './DTO/register.dto.ts';

@Controller('authentication')
export class AuthenticationController {
  constructor(
    private readonly loginService: LoginService,
    private readonly registerService: RegisterService,
  ) {}

  @Post('login')
  login(@Body() dto: LoginValidator, @Res() response: Response) {
    return this.loginService.login(dto, response);
  }

  @Post('register')
  register(@Body() dto: RegisterValidator) {
    return this.registerService.Register(dto);
  }
}
