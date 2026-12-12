import { IsUUID, IsString, IsNotEmpty, MaxLength } from 'class-validator'

export class SendMessageValidator {
    @IsUUID('all', { message: 'Channel id must be a valid UUID' })
    channel_id!: string

    // 500 matches messages.content VARCHAR(500)
    @MaxLength(500, { message: 'Message must be at most 500 characters long' })
    @IsNotEmpty({ message: 'Message cannot be empty' })
    @IsString({ message: 'Message must be a string' })
    content!: string
}
