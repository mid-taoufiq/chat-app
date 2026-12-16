export interface ChannelInviteInterface {
    token: string
    channel_id: string
    created_by: string | null
    expires_at: Date | null
    created_at: Date
}
