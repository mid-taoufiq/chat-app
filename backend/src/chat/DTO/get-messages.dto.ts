import { IsUUID, IsOptional, IsInt, Min, Max } from 'class-validator'

export class GetMessagesValidator {
    @IsUUID('all', { message: 'Channel id must be a valid UUID' })
    channel_id!: string

    // How many messages to return
    @Max(100, { message: 'Limit must be at most 100' })
    @Min(1, { message: 'Limit must be at least 1' })
    @IsInt({ message: 'Limit must be an integer' })
    @IsOptional()
    limit?: number

    // Return messages older than this message (for loading more when scrolling up)
    @IsUUID('all', { message: 'Before must be a valid message id' })
    @IsOptional()
    before?: string
}
