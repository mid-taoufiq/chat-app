import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.ts';
import cookieParser from 'cookie-parser';

async function bootstrap() {
    const app = await NestFactory.create(AppModule, {
    	instrument: ObserveInstrument,
    });
    app.use(cookieParser());
    app.enableCors({
        origin: 'http://localhost:3000',
        credentials: true
    })
    await app.listen(process.env.PORT!);
}
await bootstrap();
