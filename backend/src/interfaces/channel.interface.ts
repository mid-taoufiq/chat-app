export type ChannelType = 'private_channel' | 'public_channel' | 'direct_message' | 'group_message'

export interface ChannelInterface {
    channel_id: string
    channel_type: ChannelType
    name: string | null
    description: string | null
    owner_id: string | null
    channel_avatar_url: string | null
    created_at: Date
}
