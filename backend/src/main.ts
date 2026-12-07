import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.ts';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';

async function bootstrap() {
    const app = await NestFactory.create(AppModule, {
    	instrument: ObserveInstrument,
    });
    app.useGlobalPipes(new ValidationPipe({
		stopAtFirstError: true,
		exceptionFactory: (errors) => {
			const first_error = errors[0]
			const constraints = first_error.constraints || {}
			const first_message = Object.values(constraints)[0] || 'validation failed'
			return new BadRequestException(first_message)
		}
    }))
    app.use(cookieParser());
    app.enableCors({
		origin: 'http://localhost:3000',
		credentials: true
    })
    await app.listen(process.env.PORT ?? 4500);
}
await bootstrap();
