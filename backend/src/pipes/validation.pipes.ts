import { BadRequestException, ValidationError, ValidationPipe } from '@nestjs/common'
import { WsException } from '@nestjs/websockets'

function firstMessage(errors: ValidationError[]) {
    return Object.values(errors[0]?.constraints ?? {})[0] ?? 'validation failed'
}

export class HttpValidationPipe extends ValidationPipe {
    constructor() {
        super({
            stopAtFirstError: true,
            exceptionFactory: (errors) => new BadRequestException(firstMessage(errors)),
        })
    }
}

export class WsValidationPipe extends ValidationPipe {
    constructor() {
        super({
            stopAtFirstError: true,
            exceptionFactory: (errors) => new WsException(firstMessage(errors)),
        })
    }
}
