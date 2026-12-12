import {
    ConnectedSocket,
    OnGatewayConnection,
    OnGatewayDisconnect,
    SubscribeMessage,
    WebSocketGateway,
    WebSocketServer
} from '@nestjs/websockets'
import type { Server, Socket } from 'socket.io'
import { Content } from '../decoratores/content.decorator.ts'
import { ChatService } from './chat.service.ts'

@WebSocketGateway({
    cors: {
        origin: 'http://localhost:3000',
        credentials: true
    },
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
    constructor(
        private readonly chatService: ChatService
    ) {}
    @WebSocketServer()
    server!: Server

    handleConnection(client: Socket) {
        console.log(`Client connected: ${client.id}`)
    }

    handleDisconnect(client: Socket) {
        console.log(`Client disconnected: ${client.id}`)
    }

    @SubscribeMessage('message')
    handleMessage(@ConnectedSocket() client: Socket, @Content() content: string) {
        console.log(`Message from ${client.id}: ${content}`)
    }
}
