import { Controller, Get, Param, Post, Query, UseGuards, UsePipes } from '@nestjs/common'
import { HttpValidationPipe } from '../pipes/validation.pipes.ts'
import { ChatService } from './chat.service.ts'
import { AuthGuard } from '../guards/jwt.guard.ts'
import { GetMessagesValidator } from './dto/get-messages.dto.ts'
import { CreateInviteValidator } from './dto/create-invite.dto.ts'
import { User } from '../decoratores/user.decorator.ts'
import type { PayloadInterface } from '../interfaces/payload.interface.ts'

@UsePipes(HttpValidationPipe)
@Controller('chat')
export class ChatController {
    constructor(
        private readonly chatService: ChatService
    ) {}

    @Get("messages")
    @UseGuards(AuthGuard)
    getMessages(@Query() dto: GetMessagesValidator, @User("user_id") user: string) {
        return this.chatService.getMessagesService(dto, user)
    }

    @Post("channels/:channel_id/invites")
    @UseGuards(AuthGuard)
    createInvite(@Param() dto: CreateInviteValidator, @User("user_id") user_id: string) {
        return this.chatService.createInviteService(dto, user_id)
    }
}
