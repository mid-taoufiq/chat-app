import { createParamDecorator, ExecutionContext } from '@nestjs/common'

export const Content = createParamDecorator(
    (_data: unknown, ctx: ExecutionContext) => {
        const data = ctx.switchToWs().getData()
        return data?.content
    },
)
