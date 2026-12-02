import { Module } from '@nestjs/common';
import { AuthenticationController } from './authentication.controller.ts';
import { LoginService } from './Login.service.ts';

@Module({
  controllers: [AuthenticationController],
  providers: [LoginService]
})
export class AuthenticationModule {}
