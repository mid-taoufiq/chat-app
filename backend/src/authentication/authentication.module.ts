import { Module } from '@nestjs/common';
import { AuthenticationController } from './authentication.controller.ts';
import { LoginService } from './login.service.ts';
import { RegisterService } from './registerService.ts';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { DatabaseModule } from '../database/database.module.ts';

@Module({
	imports: [
		ThrottlerModule.forRoot([{
			ttl: 60_000,
			limit: 10,
		}]),
		JwtModule.register({
			secret: process.env.JWT_SECRET,
			signOptions: { expiresIn: '1d' },
		}),
		DatabaseModule
	],
	controllers: [AuthenticationController],
	providers: [LoginService, RegisterService],
})
export class AuthenticationModule {}
