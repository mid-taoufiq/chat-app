import { Controller, Get, Query, UseGuards, UsePipes } from '@nestjs/common'
import { HttpValidationPipe } from '../pipes/validation.pipes.ts'
import { ChatService } from './chat.service.ts'
import { AuthGuard } from '../guards/jwt.guard.ts'
import { GetMessagesValidator } from './DTO/get-messages.dto.ts'

@UsePipes(HttpValidationPipe)
@Controller('chat')
export class ChatController {
    constructor(
        private readonly chatService: ChatService
    ) {}

    @Get("messages")
    @UseGuards(AuthGuard)
    getMessages(@Query() dto: GetMessagesValidator) {
        return this.chatService.getMessagesService(dto)
    }
}
