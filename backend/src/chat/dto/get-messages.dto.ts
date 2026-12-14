import { IsUUID, IsOptional } from 'class-validator'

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
