import { createParamDecorator, ExecutionContext } from '@nestjs/common'
import type { Socket } from 'socket.io'
import { PayloadInterface } from '../interfaces/payload.interface.ts'

export const WsUser = createParamDecorator(
    (key: keyof PayloadInterface | undefined, ctx: ExecutionContext) => {
        const client = ctx.switchToWs().getClient<Socket>()
        const user: PayloadInterface | undefined = client.data.user
        return key ? user?.[key] : user
    },
)
