import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import type { Request, Response } from 'express'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { DatabaseService } from '../database/database.service.ts'
import { UserInterface } from '../interfaces/user.interface.ts'

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo'

const STATE_COOKIE = 'google_oauth_state'
const VERIFIER_COOKIE = 'google_oauth_verifier'
const OAUTH_COOKIE_PATH = '/authentication/google'

interface GoogleUserInfo {
    sub: string
    email?: string
    email_verified?: boolean
    name?: string
}

// Thrown when the Google email already belongs to another account (e.g. a password account)
class EmailInUseError extends Error {}

@Injectable()
export class GoogleService {
    private logger = new Logger(GoogleService.name)

    constructor(
        private readonly database: DatabaseService,
        private readonly jwtService: JwtService,
        private readonly config: ConfigService,
    ) {}

    private get frontendUrl() {
        return this.config.get<string>('FRONTEND_URL', 'http://localhost:3000')
    }

    redirectToGoogle(response: Response) {
        const state = randomBytes(32).toString('base64url')
        const verifier = randomBytes(32).toString('base64url')
        const challenge = createHash('sha256').update(verifier).digest('base64url')

        // 'lax' (not 'strict') so the cookies are sent on the top-level redirect back from Google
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
            client_id: this.config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
            redirect_uri: this.config.getOrThrow<string>('GOOGLE_CALLBACK_URL'),
            response_type: 'code',
            scope: 'openid email profile',
            state,
            code_challenge: challenge,
            code_challenge_method: 'S256',
            prompt: 'select_account',
        })
        return response.redirect(`${GOOGLE_AUTH_URL}?${params}`)
    }

    async handleCallback(request: Request, response: Response) {
        const { code, state, error } = request.query
        const expectedState: string | undefined = request.cookies?.[STATE_COOKIE]
        const verifier: string | undefined = request.cookies?.[VERIFIER_COOKIE]

        response.clearCookie(STATE_COOKIE, { path: OAUTH_COOKIE_PATH })
        response.clearCookie(VERIFIER_COOKIE, { path: OAUTH_COOKIE_PATH })

        try {
            if (error)
                return this.fail(response, `Google returned error: ${error}`)
            if (typeof code !== 'string' || typeof state !== 'string' || !expectedState || !verifier)
                return this.fail(response, 'Missing code, state or OAuth cookies')
            if (!this.safeEqual(state, expectedState))
                return this.fail(response, 'OAuth state mismatch')

            const accessToken = await this.exchangeCode(code, verifier)
            const profile = await this.fetchUserInfo(accessToken)
            if (!profile.email || !profile.email_verified)
                return this.fail(response, 'Google email is missing or not verified')

            const userId = await this.findOrCreateUser(profile)
            const token = await this.jwtService.signAsync({ user_id: userId })
            response.cookie('access_token', token, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'strict',
                maxAge: 24 * 60 * 60 * 1000,
            })
            return response.redirect(this.frontendUrl)
        } catch (err) {
            if (err instanceof EmailInUseError)
                return this.fail(response, 'Google email already belongs to another account', 'email_in_use')
            this.logger.error('Error occurred during Google OAuth callback:\n', err)
            return this.fail(response)
        }
    }

    private fail(response: Response, reason?: string, errorCode = 'google_auth_failed') {
        if (reason)
            this.logger.warn(`Google login rejected: ${reason}`)
        return response.redirect(`${this.frontendUrl}?error=${errorCode}`)
    }

    private safeEqual(a: string, b: string) {
        const bufA = Buffer.from(a)
        const bufB = Buffer.from(b)
        return bufA.length === bufB.length && timingSafeEqual(bufA, bufB)
    }

    private async exchangeCode(code: string, verifier: string): Promise<string> {
        const res = await fetch(GOOGLE_TOKEN_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                code,
                client_id: this.config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
                client_secret: this.config.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
                redirect_uri: this.config.getOrThrow<string>('GOOGLE_CALLBACK_URL'),
                grant_type: 'authorization_code',
                code_verifier: verifier,
            }),
        })
        if (!res.ok)
            throw new Error(`Token exchange failed (${res.status}): ${await res.text()}`)
        const data = await res.json() as { access_token: string }
        return data.access_token
    }

    private async fetchUserInfo(accessToken: string): Promise<GoogleUserInfo> {
        const res = await fetch(GOOGLE_USERINFO_URL, {
            headers: { Authorization: `Bearer ${accessToken}` },
        })
        if (!res.ok)
            throw new Error(`Userinfo request failed (${res.status}): ${await res.text()}`)
        return await res.json() as GoogleUserInfo
    }

    // Callers make sure profile.email is set and verified
    private async findOrCreateUser(profile: GoogleUserInfo): Promise<string> {
        const existing = await this.database.query<Pick<UserInterface, 'user_id'>>(
            'SELECT user_id FROM users WHERE google_id = $1',
            [profile.sub],
        )
        if (existing[0])
            return existing[0].user_id

        const email = profile.email!.toLowerCase()
        const base = this.baseUsername(profile)
        for (let attempt = 0; attempt < 5; attempt++) {
            const username = attempt === 0 ? base : `${base}_${randomBytes(3).toString('hex')}`
            try {
                const rows = await this.database.query<Pick<UserInterface, 'user_id'>>(
                    `INSERT INTO users (username, email, google_id) VALUES ($1, $2, $3)
                    ON CONFLICT (google_id) DO NOTHING
                    RETURNING user_id`,
                    [username, email, profile.sub],
                )
                if (rows[0])
                    return rows[0].user_id
                // Another request created this Google user concurrently
                const raced = await this.database.query<Pick<UserInterface, 'user_id'>>(
                    'SELECT user_id FROM users WHERE google_id = $1',
                    [profile.sub],
                )
                return raced[0].user_id
            } catch (error: any) {
                // Not linked automatically: the existing account's email was never verified by us,
                // so someone could have registered it first to take over the Google user's account
                if (error.code === '23505' && error.constraint === 'users_email_key')
                    throw new EmailInUseError()
                if (error.code !== '23505' || error.constraint !== 'users_username_key')
                    throw error
                // username taken: retry with a suffix
            }
        }
        throw new Error('Could not generate a unique username')
    }

    private baseUsername(profile: GoogleUserInfo) {
        const source = profile.email?.split('@')[0] ?? profile.name ?? ''
        const cleaned = source.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20)
        return cleaned || 'user'
    }
}
