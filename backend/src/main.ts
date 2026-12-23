import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule, ObserveInstrument } from './app.module.ts';
import cookieParser from 'cookie-parser';
import { RedisIoAdapter } from './redis/redis-io.adapter.ts';

async function bootstrap() {
    const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    	instrument: ObserveInstrument,
    });
    if (process.env.TRUST_PROXY)
        app.set('trust proxy', Number(process.env.TRUST_PROXY));
    app.use(cookieParser());
    const redisIoAdapter = new RedisIoAdapter(app);
    await redisIoAdapter.connectToRedis();
    app.useWebSocketAdapter(redisIoAdapter);
    app.enableCors({
        origin: 'http://localhost:3000',
        credentials: true
    })
    await app.listen(process.env.PORT!);
}
await bootstrap();
