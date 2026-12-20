export interface UserInterface {
    user_id: string
    username: string
    email: string
    password: string | null
    google_id: string | null
    github_id: string | null
    user_avatar_url: string | null
    created_at: Date
}
