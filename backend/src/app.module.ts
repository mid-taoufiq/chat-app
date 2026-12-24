import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { AuthenticationModule } from './authentication/authentication.module.ts';
import { DatabaseModule } from './database/database.module.js';
import { RedisModule } from './redis/redis.module.ts';
import { ConfigModule } from '@nestjs/config';
import { ChatModule } from './chat/chat.module.ts';
import { UploadsModule } from './uploads/uploads.module.ts';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
	imports: [
		ConfigModule.forRoot({
			ignoreEnvFile: process.env.NODE_ENV === 'production',
			envFilePath: '.env',
			isGlobal: true
		}),
		AuthenticationModule,
		DatabaseModule,
		RedisModule,
		ChatModule,
		UploadsModule
	]
})
export class AppModule {}
