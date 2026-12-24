import { IsUUID } from 'class-validator'

export class ChannelAvatarValidator {
    @IsUUID('all', { message: 'Channel id must be a valid UUID' })
    channel_id!: string
}
