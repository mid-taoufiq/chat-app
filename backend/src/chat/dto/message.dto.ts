import { IsUUID, IsString, IsNotEmpty, IsOptional, MaxLength } from 'class-validator'

export class GetMessagesValidator {
    @IsUUID('all', { message: 'Channel id must be a valid UUID' })
    channel_id!: string

    @IsUUID('all', { message: 'Before must be a valid message id' })
    @IsOptional()
    before?: string

    @IsUUID('all', { message: 'After must be a valid message id' })
    @IsOptional()
    after?: string
}

export class SendMessageValidator {
    @IsUUID('all', { message: 'Channel id must be a valid UUID' })
    channel_id!: string

    @MaxLength(500, { message: 'Message must be at most 500 characters long' })
    @IsString({ message: 'Message must be a string' })
    @IsNotEmpty({ message: 'Message cannot be empty' })
    content!: string
}

export class EditMessageValidator {
    @IsUUID('all', { message: 'Channel id must be a valid UUID' })
    channel_id!: string

    @IsUUID('all', { message: 'Message id must be a valid UUID' })
    message_id!: string

    @MaxLength(500, { message: 'Message must be at most 500 characters long' })
    @IsString({ message: 'Message must be a string' })
    @IsNotEmpty({ message: 'Message cannot be empty' })
    content!: string
}

export class DeleteMessageValidator {
    @IsUUID('all', { message: 'Channel id must be a valid UUID' })
    channel_id!: string

    @IsUUID('all', { message: 'Message id must be a valid UUID' })
    message_id!: string
}
