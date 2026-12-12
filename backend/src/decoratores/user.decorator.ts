import { createParamDecorator, ExecutionContext } from '@nestjs/common'
import { Request } from 'express'
import { PayloadInterface } from '../interfaces/payload.interface.ts'

export const User = createParamDecorator(
    (key: keyof PayloadInterface | undefined, ctx: ExecutionContext) => {
        const request = ctx.switchToHttp().getRequest<Request & { user?: PayloadInterface }>()
        const user = request.user
        return key ? user?.[key] : user
    },
)
