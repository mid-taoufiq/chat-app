import { Body, Controller, Get, Param, Post, Query, UseGuards, UsePipes } from '@nestjs/common'
import { HttpValidationPipe } from '../pipes/validation.pipes.ts'
import { MessageService } from './message.service.ts'
import { ChannelService } from './channel.service.ts'
import { ChatGateway } from './chat.gateway.ts'
import { AuthGuard } from '../guards/jwt.guard.ts'
import { GetMessagesValidator } from './dto/get-messages.dto.ts'
import { CreateInviteValidator } from './dto/create-invite.dto.ts'
import { CreateChannelValidator } from './dto/create-channel.dto.ts'
import { CreateDirectMessageValidator } from './dto/create-direct-message.dto.ts'
import { SearchChannelsValidator } from './dto/search-channels.dto.ts'
import { User } from '../decoratores/user.decorator.ts'
import type { PayloadInterface } from '../interfaces/payload.interface.ts'

@UsePipes(HttpValidationPipe)
@Controller('chat')
export class ChatController {
    constructor(
        private readonly messageService: MessageService,
        private readonly channelService: ChannelService,
        private readonly chatGateway: ChatGateway
    ) {}

    @Get("messages")
    @UseGuards(AuthGuard)
    getMessages(@Query() dto: GetMessagesValidator, @User("user_id") user: string) {
        return this.messageService.getMessagesService(dto, user)
    }

    @Get("channels")
    @UseGuards(AuthGuard)
    listMyChannels(@User("user_id") user_id: string) {
        return this.channelService.listMyChannelsService(user_id)
    }

    @Get("channels/search")
    @UseGuards(AuthGuard)
    searchChannels(@Query() dto: SearchChannelsValidator) {
        return this.channelService.searchChannelsService(dto.q)
    }

    @Post("channels")
    @UseGuards(AuthGuard)
    async createChannel(@Body() dto: CreateChannelValidator, @User("user_id") user_id: string) {
        const channel = await this.channelService.createChannelService(dto, user_id)
        this.chatGateway.joinChannelRoom([user_id], channel.channel_id)
        return channel
    }

    @Post("direct-messages")
    @UseGuards(AuthGuard)
    async createDirectMessage(@Body() dto: CreateDirectMessageValidator, @User("user_id") user_id: string) {
        const channel = await this.channelService.createDirectMessageService(dto, user_id)
        this.chatGateway.joinChannelRoom([user_id, dto.user_id], channel.channel_id)
        return channel
    }

    @Post("channels/:channel_id/invites")
    @UseGuards(AuthGuard)
    createInvite(@Param() dto: CreateInviteValidator, @User("user_id") user_id: string) {
        return this.channelService.createInviteService(dto, user_id)
    }
}
