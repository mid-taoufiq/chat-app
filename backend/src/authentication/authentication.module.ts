import { Module } from '@nestjs/common';
import { AuthenticationController } from './authentication.controller.ts';
import { LoginService } from './login.service.ts';
import { RegisterService } from './registerService.ts';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { DatabaseModule } from '../database/database.module.ts';
import { LogoutService } from './logout.service.ts';
import { GoogleService } from './google.service.ts';
import { GithubService } from './github.service.ts';
import { MeService } from './me.service.ts';
import { RedisModule } from '../redis/redis.module.ts';
import { ConfigService } from '@nestjs/config';
import { ChatModule } from '../chat/chat.module.ts';

@Module({
	imports: [
		ThrottlerModule.forRoot({
			throttlers: [{ ttl: 300000, limit: 20 }],
			errorMessage: 'Too many attempts, try again in 5 minutes'
		}),
		JwtModule.registerAsync({
			inject: [ConfigService],
			useFactory: (config: ConfigService) => ({
				secret: config.getOrThrow<string>('JWT_SECRET'),
				signOptions: { expiresIn: '1d' },
			}),
		}),
		DatabaseModule,
		RedisModule,
		ChatModule
	],
	controllers: [AuthenticationController],
	providers: [LoginService, RegisterService, LogoutService, GoogleService, GithubService, MeService],
})
export class AuthenticationModule {}
