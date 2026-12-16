import { IsUUID, IsOptional, IsString } from 'class-validator'

export class JoinChannelValidator {
    @IsUUID('all', { message: 'channel id must be a valid UUID' })
    channel_id!: string

    @IsString({ message: 'Invite token must be a string' })
    @IsOptional()
    invite_token?: string
}
