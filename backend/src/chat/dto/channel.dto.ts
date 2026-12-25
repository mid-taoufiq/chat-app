import { IsIn, IsUUID, IsString, IsNotEmpty, IsOptional, MaxLength } from 'class-validator'

export class CreateChannelValidator {
    @IsIn(['public_channel', 'private_channel'], { message: 'Channel type must be public_channel or private_channel' })
    channel_type!: 'public_channel' | 'private_channel'

    @MaxLength(100, { message: 'Channel name must be at most 100 characters long' })
    @IsString({ message: 'Channel name must be a string' })
    @IsNotEmpty({ message: 'Channel name is required' })
    name!: string

    @MaxLength(200, { message: 'Description must be at most 200 characters long' })
    @IsString({ message: 'Description must be a string' })
    @IsOptional()
    description?: string
}

export class CreateDirectMessageValidator {
    @IsUUID('all', { message: 'User id must be a valid UUID' })
    user_id!: string
}

export class SearchChannelsValidator {
    @MaxLength(100, { message: 'Search must be at most 100 characters long' })
    @IsString({ message: 'Search must be a string' })
    @IsNotEmpty({ message: 'Search cannot be empty' })
    q!: string
}

export class JoinChannelValidator {
    @IsUUID('all', { message: 'channel id must be a valid UUID' })
    channel_id!: string

    @IsString({ message: 'Invite token must be a string' })
    @IsOptional()
    invite_token?: string
}

export class CreateInviteValidator {
    @IsUUID('all', { message: 'Channel id must be a valid UUID' })
    channel_id!: string
}
