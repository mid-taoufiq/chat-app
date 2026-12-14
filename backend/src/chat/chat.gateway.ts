import { UsePipes } from '@nestjs/common'
import {
    ConnectedSocket,
    MessageBody,
    OnGatewayConnection,
    OnGatewayDisconnect,
    OnGatewayInit,
    SubscribeMessage,
    WebSocketGateway,
    WebSocketServer
} from '@nestjs/websockets'
import type { Server, Socket } from 'socket.io'
import { ChatService } from './chat.service.ts'
import { WsAuthMiddleware } from '../middlewares/ws-auth.middleware.ts'
import { WsValidationPipe } from '../pipes/validation.pipes.ts'
import { WsUser } from '../decoratores/ws-user.decorator.ts'
import { SendMessageValidator } from './dto/send-message.dto.ts'
import { EditMessageValidator } from './dto/edit-message.dto.ts'
import { DeleteMessageValidator } from './dto/delete-message.dto.ts'

@UsePipes(WsValidationPipe)
@WebSocketGateway({
    cors: {
        origin: 'http://localhost:3000',
        credentials: true
    },
})
export class ChatGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
    constructor(
        private readonly chatService: ChatService,
        private readonly wsAuthMiddleware: WsAuthMiddleware
    ) {}
    @WebSocketServer()
    server!: Server

    afterInit(server: Server) {
        server.use((socket, next) => this.wsAuthMiddleware.use(socket, next))
    }

    handleConnection(client: Socket) {
        console.log(`Client connected: ${client.id}`)
        const timer = setTimeout(() => {
            client.disconnect(true)
        }, client.data.user.exp * 1000 - Date.now());
        client.on("disconnect", () => {
            clearTimeout(timer)
        })
        client.join(`user_id:${client.data.user.user_id}`)
    }

    handleDisconnect(client: Socket) {
        console.log(`Client disconnected: ${client.id}`)
    }

    disconnectUser(user_id: string) {
        this.server.in(`user_id:${user_id}`).disconnectSockets(true)
    }

    @SubscribeMessage('send-message')
    async sendMessage( @ConnectedSocket() client: Socket, @MessageBody() dto: SendMessageValidator, @WsUser('user_id') user_id: string) {
        console.log(`Message from ${user_id}: ${dto.content}`)
        const message = await this.chatService.sendMessageService(dto, user_id)
        client.to(`channel:${dto.channel_id}`).emit("new-message", message)
        return message
    }

    @SubscribeMessage('delete-message')
    async deleteMessage(@MessageBody() dto: DeleteMessageValidator, @WsUser('user_id') user_id: string) {
        const row = await this.chatService.deleteMessageService(dto, user_id)
        this.server.to(`channel:${row.channel_id}`).emit('message-deleted', {
            message_id: row.message_id,
            channel_id: row.channel_id
        })
        console.log(`Message ${dto.message_id} removed`)
        return { message: "Message deleted" }
    }

    @SubscribeMessage('edit-message')
    async editMessage(@MessageBody() dto: EditMessageValidator, @WsUser('user_id') user_id: string) {
        const row = await this.chatService.editMessageService(dto, user_id)
        this.server.to(`channel:${row.channel_id}`).emit('message-edited', {
            content: row.content,
            message_id: row.message_id,
            channel_id: row.channel_id
        })
        console.log(`Message ${dto.message_id} edited to: ${dto.content}`)
        return { message: "Message edited" }
    }
}
