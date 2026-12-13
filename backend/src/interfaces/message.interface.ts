export interface MessageInterface {
    message_id: string
    channel_id: string
    user_id: string
    content: string | null
    edited: boolean
    deleted: boolean
    created_at: Date
}
