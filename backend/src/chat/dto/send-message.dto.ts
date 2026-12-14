import { IsUUID, IsString, IsNotEmpty, MaxLength } from 'class-validator'

export class SendMessageValidator {
    @IsUUID('all', { message: 'Channel id must be a valid UUID' })
    channel_id!: string

    @MaxLength(500, { message: 'Message must be at most 500 characters long' })
    @IsString({ message: 'Message must be a string' })
    @IsNotEmpty({ message: 'Message cannot be empty' })
    content!: string
}
