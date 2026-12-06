import { Module } from '@nestjs/common';
import { AuthenticationController } from './authentication.controller.ts';
import { LoginService } from './Login.service.ts';
import { RegisterService } from './RegisterService.ts';
import { JwtModule } from '@nestjs/jwt';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: { expiresIn: '1d' },
    }),
  ],
  controllers: [AuthenticationController],
  providers: [LoginService, RegisterService],
})
export class AuthenticationModule {}
