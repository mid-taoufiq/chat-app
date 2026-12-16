export interface ChannelInviteInterface {
    token: string
    channel_id: string
    created_by: string | null
    expires_at: Date
    created_at: Date
}
