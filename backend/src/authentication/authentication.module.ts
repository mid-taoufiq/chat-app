import { Module } from '@nestjs/common';
import { AuthenticationController } from './authentication.controller.ts';
import { LoginService } from './Login.service.ts';
import { RegisterService } from './RegisterService.ts';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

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
  ],
  controllers: [AuthenticationController],
  providers: [LoginService, RegisterService],
})
export class AuthenticationModule {}
