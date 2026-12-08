import { Module } from '@nestjs/common';
import { AuthenticationController } from './authentication.controller.ts';
import { LoginService } from './login.service.ts';
import { RegisterService } from './registerService.ts';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { DatabaseModule } from '../database/database.module.ts';
import { LogoutService } from './logout.service.ts';
import { RedisModule } from '../redis/redis.module.ts';
import { ConfigService } from '@nestjs/config';

@Module({
	imports: [
		ThrottlerModule.forRoot({
			throttlers: [{ ttl: 60000, limit: 10 }],
			errorMessage: 'too many attempts, try again in 1 minute'
		}),
		JwtModule.registerAsync({
			inject: [ConfigService],
			useFactory: (config: ConfigService) => ({
				secret: config.getOrThrow<string>('JWT_SECRET'),
				signOptions: { expiresIn: '1d' },
			}),
		}),
		DatabaseModule,
		RedisModule
	],
	controllers: [AuthenticationController],
	providers: [LoginService, RegisterService, LogoutService],
})
export class AuthenticationModule {}
