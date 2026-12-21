CREATE TABLE IF NOT EXISTS users (
    user_id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    username VARCHAR(30) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR,
    google_id VARCHAR UNIQUE,
    github_id VARCHAR UNIQUE,
    user_avatar_url VARCHAR,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS blacklisted_tokens (
    token TEXT PRIMARY KEY,
    expired_at TIMESTAMPTZ NOT NULL
);

CREATE TYPE channel_types AS ENUM (
    'private_channel',
    'public_channel',
    'direct_message'
);

CREATE TABLE IF NOT EXISTS channels (
    channel_id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    channel_type channel_types NOT NULL,
    owner_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
    name VARCHAR(100),
    description VARCHAR(200),
    channel_avatar_url VARCHAR,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT channels_owner_check CHECK (channel_type = 'direct_message' OR owner_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS channels_name_idx ON channels(name);

CREATE TABLE IF NOT EXISTS channel_invites (
    token VARCHAR PRIMARY KEY,
    channel_id UUID REFERENCES channels(channel_id) ON DELETE CASCADE NOT NULL,
    created_by UUID REFERENCES users(user_id) ON DELETE SET NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS channel_invites_channel_id_idx ON channel_invites(channel_id);

CREATE TABLE IF NOT EXISTS channel_members (
    channel_id UUID REFERENCES channels(channel_id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
    PRIMARY KEY (channel_id, user_id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS channel_members_user_id_idx ON channel_members(user_id);

CREATE TABLE IF NOT EXISTS messages (
    message_id UUID DEFAULT uuidv7() PRIMARY KEY,
    channel_id UUID REFERENCES channels(channel_id) ON DELETE CASCADE NOT NULL,
    user_id UUID REFERENCES users(user_id) ON DELETE CASCADE NOT NULL,
    content VARCHAR(500),
    edited BOOLEAN DEFAULT false NOT NULL,
    deleted BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS messages_channel_id_message_id_idx ON messages(channel_id, message_id);
