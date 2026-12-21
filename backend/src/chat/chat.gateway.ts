import { Logger, UsePipes } from '@nestjs/common'
import {
    ConnectedSocket,
    MessageBody,
    OnGatewayConnection,
    OnGatewayDisconnect,
    OnGatewayInit,
    SubscribeMessage,
    WebSocketGateway,
    WebSocketServer,
    WsException
} from '@nestjs/websockets'
import type { Server, Socket } from 'socket.io'
import { MessageService } from './message.service.ts'
import { ChannelService } from './channel.service.ts'
import { WsAuthMiddleware } from '../middlewares/ws-auth.middleware.ts'
import { WsValidationPipe } from '../pipes/validation.pipes.ts'
import { WsUser } from '../decoratores/ws-user.decorator.ts'
import { SendMessageValidator } from './dto/send-message.dto.ts'
import { EditMessageValidator } from './dto/edit-message.dto.ts'
import { DeleteMessageValidator } from './dto/delete-message.dto.ts'
import { JoinChannelValidator } from './dto/join-channel.dto.ts'

@UsePipes(WsValidationPipe)
@WebSocketGateway({
    cors: {
        origin: 'http://localhost:3000',
        credentials: true
    },
})
export class ChatGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
    constructor(
        private readonly messageService: MessageService,
        private readonly channelService: ChannelService,
        private readonly wsAuthMiddleware: WsAuthMiddleware
    ) {}
    
    @WebSocketServer() server!: Server

    private logger = new Logger(ChatGateway.name)

    afterInit(server: Server) {
        server.use((socket, next) => this.wsAuthMiddleware.use(socket, next))
    }

    async handleConnection(client: Socket) {
        try {
            console.log(`Client connected: ${client.id}`)
            const timer = setTimeout(() => { client.disconnect(true) }, client.data.user.exp * 1000 - Date.now());
            client.on("disconnect", () => { clearTimeout(timer) })
            client.join(`user_id:${client.data.user.user_id}`)
            const rows = await this.channelService.getUserChannels(client.data.user.user_id)
            if (!client.connected)
                return
            client.join(rows.map(row => `channel:${row.channel_id}`))
        } catch(error) {
            this.logger.error("Handle connection fail\n", error)
            client.emit("connection failed")
            client.disconnect(true)
        }
    }

    handleDisconnect(client: Socket) {
        console.log(`Client disconnected: ${client.id}`)
    }

    // Puts the users' open sockets in a channel's room, so they get its live messages without reconnecting
    joinChannelRoom(user_ids: string[], channel_id: string) {
        this.server.in(user_ids.map(id => `user_id:${id}`)).socketsJoin(`channel:${channel_id}`)
    }

    disconnectUser(user_id: string) {
        this.server.in(`user_id:${user_id}`).disconnectSockets(true)
    }

    @SubscribeMessage('send-message')
    async sendMessage( @ConnectedSocket() client: Socket, @MessageBody() dto: SendMessageValidator, @WsUser('user_id') user_id: string) {
        console.log(`Message from ${user_id}: ${dto.content}`)
        const message = await this.messageService.sendMessageService(dto, user_id)
        client.to(`channel:${dto.channel_id}`).emit("new-message", message)
        return message
    }

    @SubscribeMessage('delete-message')
    async deleteMessage(@MessageBody() dto: DeleteMessageValidator, @WsUser('user_id') user_id: string) {
        const row = await this.messageService.deleteMessageService(dto, user_id)
        this.server.to(`channel:${row.channel_id}`).emit('message-deleted', {
            message_id: row.message_id,
            channel_id: row.channel_id
        })
        console.log(`Message ${dto.message_id} removed`)
        return { message: "Message deleted" }
    }

    @SubscribeMessage('edit-message')
    async editMessage(@MessageBody() dto: EditMessageValidator, @WsUser('user_id') user_id: string) {
        const row = await this.messageService.editMessageService(dto, user_id)
        this.server.to(`channel:${row.channel_id}`).emit('message-edited', {
            content: row.content,
            message_id: row.message_id,
            channel_id: row.channel_id
        })
        console.log(`Message ${dto.message_id} edited to: ${dto.content}`)
        return { message: "Message edited" }
    }

    @SubscribeMessage('join-public-channel')
    async joinPublicChannel(@MessageBody() dto: JoinChannelValidator, @WsUser('user_id') user_id: string) {
        const result = await this.channelService.joinPublicChannelService(dto, user_id)
        return this.afterJoin(result.channel_id, user_id, result.joined)
    }

    @SubscribeMessage('join-private-channel')
    async joinPrivateChannel(@MessageBody() dto: JoinChannelValidator, @WsUser('user_id') user_id: string) {
        const result = await this.channelService.joinPrivateChannelService(dto, user_id)
        return this.afterJoin(result.channel_id, user_id, result.joined)
    }

    private afterJoin(channel_id: string, user_id: string, joined: boolean) {
        this.server.in(`user_id:${user_id}`).socketsJoin(`channel:${channel_id}`)
        if (joined)
            this.server.to(`channel:${channel_id}`).except(`user_id:${user_id}`).emit('member-joined', { channel_id, user_id })
        return { channel_id, joined }
    }
}
