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
import { GetMessagesValidator } from './DTO/get-messages.dto.ts'
import { SendMessageValidator } from './DTO/send-message.dto.ts'
import { EditMessageValidator } from './DTO/edit-message.dto.ts'
import { DeleteMessageValidator } from './DTO/delete-message.dto.ts'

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
    }

    handleDisconnect(client: Socket) {
        console.log(`Client disconnected: ${client.id}`)
    }

    @SubscribeMessage('send-message')
    async sendMessage(
        @ConnectedSocket() client: Socket,
        @MessageBody() dto: SendMessageValidator,
        @WsUser('user_id') user_id: string
    ) {
        console.log(`Message from ${user_id}: ${dto.content}`)
        const message = await this.chatService.sendMessageService(dto, user_id)
        client.to(`channel:${dto.channel_id}`).emit("new-message", message)
        return message
    }

    @SubscribeMessage('remove-message')
    removeMessage(
        @MessageBody() dto: DeleteMessageValidator
    ) {
        console.log(`Message ${dto.message_id} removed`)
    }

    @SubscribeMessage('edit-message')
    editMessage(
        @MessageBody() dto: EditMessageValidator
    ) {
        console.log(`Message ${dto.message_id} edited to: ${dto.content}`)
    }
}
