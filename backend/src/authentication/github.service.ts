import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import type { Request, Response } from 'express'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { DatabaseService } from '../database/database.service.ts'
import { UserInterface } from '../interfaces/user.interface.ts'

const GITHUB_AUTH_URL = 'https://github.com/login/oauth/authorize'
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token'
const GITHUB_USER_URL = 'https://api.github.com/user'
const GITHUB_EMAILS_URL = 'https://api.github.com/user/emails'

const STATE_COOKIE = 'github_oauth_state'
const VERIFIER_COOKIE = 'github_oauth_verifier'
const OAUTH_COOKIE_PATH = '/authentication/github'

const GITHUB_API_HEADERS = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'chat-app',
}

interface GithubUser {
    id: number
    login: string
}

interface GithubEmail {
    email: string
    primary: boolean
    verified: boolean
}

class EmailInUseError extends Error {}

@Injectable()
export class GithubService {
    private logger = new Logger(GithubService.name)

    constructor(
        private readonly database: DatabaseService,
        private readonly jwt: JwtService,
        private readonly config: ConfigService,
    ) {}

    private get frontendUrl() {
        return this.config.get<string>('FRONTEND_URL', 'http://localhost:3000')
    }

    redirectToGithub(response: Response) {
        const state = randomBytes(32).toString('base64url')
        const verifier = randomBytes(32).toString('base64url')
        const challenge = createHash('sha256').update(verifier).digest('base64url')

        const cookieOptions = {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax' as const,
            path: OAUTH_COOKIE_PATH,
            maxAge: 10 * 60 * 1000,
        }
        response.cookie(STATE_COOKIE, state, cookieOptions)
        response.cookie(VERIFIER_COOKIE, verifier, cookieOptions)

        const params = new URLSearchParams({
            client_id: this.config.getOrThrow<string>('GITHUB_CLIENT_ID'),
            redirect_uri: this.config.getOrThrow<string>('GITHUB_CALLBACK_URL'),
            scope: 'read:user user:email',
            state,
            code_challenge: challenge,
            code_challenge_method: 'S256',
            allow_signup: 'true',
        })
        return response.redirect(`${GITHUB_AUTH_URL}?${params}`)
    }

    async handleCallback(request: Request, response: Response) {
        const { code, state, error } = request.query
        const expectedState: string | undefined = request.cookies?.[STATE_COOKIE]
        const verifier: string | undefined = request.cookies?.[VERIFIER_COOKIE]

        response.clearCookie(STATE_COOKIE, { path: OAUTH_COOKIE_PATH })
        response.clearCookie(VERIFIER_COOKIE, { path: OAUTH_COOKIE_PATH })

        try {
            if (error)
                return this.fail(response, `GitHub returned error: ${error}`)
            if (typeof code !== 'string' || typeof state !== 'string' || !expectedState || !verifier)
                return this.fail(response, 'Missing code, state or OAuth cookies')
            if (!this.safeEqual(state, expectedState))
                return this.fail(response, 'OAuth state mismatch')

            const accessToken = await this.exchangeCode(code, verifier)
            const user = await this.fetchUser(accessToken)
            const email = await this.fetchPrimaryEmail(accessToken)
            if (!email)
                return this.fail(response, 'GitHub account has no verified primary email')

            const userId = await this.findOrCreateUser(user, email)
            const token = await this.jwt.signAsync({ user_id: userId })
            response.cookie('access_token', token, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'strict',
                maxAge: 24 * 60 * 60 * 1000,
            })
            return response.redirect(this.frontendUrl)
        } catch (err) {
            if (err instanceof EmailInUseError)
                return this.fail(response, 'GitHub email already belongs to another account', 'email_in_use')
            this.logger.error('Error occurred during GitHub OAuth callback:\n', err)
            return this.fail(response)
        }
    }

    private fail(response: Response, reason?: string, errorCode = 'github_auth_failed') {
        if (reason)
            this.logger.warn(`GitHub login rejected: ${reason}`)
        return response.redirect(`${this.frontendUrl}/login?error=${errorCode}`)
    }

    private safeEqual(a: string, b: string) {
        const bufA = Buffer.from(a)
        const bufB = Buffer.from(b)
        return bufA.length === bufB.length && timingSafeEqual(bufA, bufB)
    }

    private async exchangeCode(code: string, verifier: string): Promise<string> {
        const res = await fetch(GITHUB_TOKEN_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
            body: new URLSearchParams({
                code,
                client_id: this.config.getOrThrow<string>('GITHUB_CLIENT_ID'),
                client_secret: this.config.getOrThrow<string>('GITHUB_CLIENT_SECRET'),
                redirect_uri: this.config.getOrThrow<string>('GITHUB_CALLBACK_URL'),
                code_verifier: verifier,
            }),
        })
        const data = await res.json() as { access_token?: string, error?: string, error_description?: string }
        if (!res.ok || !data.access_token)
            throw new Error(`Token exchange failed (${res.status}): ${data.error ?? ''} ${data.error_description ?? ''}`)
        return data.access_token
    }

    private async fetchUser(accessToken: string): Promise<GithubUser> {
        const res = await fetch(GITHUB_USER_URL, {
            headers: { ...GITHUB_API_HEADERS, Authorization: `Bearer ${accessToken}` },
        })
        if (!res.ok)
            throw new Error(`User request failed (${res.status}): ${await res.text()}`)
        return await res.json() as GithubUser
    }

    private async fetchPrimaryEmail(accessToken: string): Promise<string | undefined> {
        const res = await fetch(GITHUB_EMAILS_URL, {
            headers: { ...GITHUB_API_HEADERS, Authorization: `Bearer ${accessToken}` },
        })
        if (!res.ok)
            throw new Error(`Emails request failed (${res.status}): ${await res.text()}`)
        const emails = await res.json() as GithubEmail[]
        return emails.find(e => e.primary && e.verified)?.email.toLowerCase()
    }

    private async findOrCreateUser(user: GithubUser, email: string): Promise<string> {
        const githubId = String(user.id)
        const existing = await this.database.query<Pick<UserInterface, 'user_id'>>(
            'SELECT user_id FROM users WHERE github_id = $1',
            [githubId],
        )
        if (existing[0])
            return existing[0].user_id

        const base = this.baseUsername(user)
        for (let attempt = 0; attempt < 5; attempt++) {
            const username = attempt === 0 ? base : `${base}_${randomBytes(3).toString('hex')}`
            try {
                const rows = await this.database.query<Pick<UserInterface, 'user_id'>>(
                    `INSERT INTO users (username, email, github_id) VALUES ($1, $2, $3)
                    ON CONFLICT (github_id) DO NOTHING
                    RETURNING user_id`,
                    [username, email, githubId],
                )
                if (rows[0])
                    return rows[0].user_id
                const raced = await this.database.query<Pick<UserInterface, 'user_id'>>(
                    'SELECT user_id FROM users WHERE github_id = $1',
                    [githubId],
                )
                return raced[0].user_id
            } catch (error: any) {
                if (error.code === '23505' && error.constraint === 'users_email_key')
                    throw new EmailInUseError()
                if (error.code !== '23505' || error.constraint !== 'users_username_key')
                    throw error
            }
        }
        throw new Error('Could not generate a unique username')
    }

    private baseUsername(user: GithubUser) {
        const cleaned = user.login.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20)
        return cleaned || 'user'
    }
}
