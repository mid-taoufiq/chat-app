import { IsUUID } from 'class-validator'

export class DeleteMessageValidator {
    @IsUUID('all', { message: 'Message id must be a valid UUID' })
    message_id!: string
}
