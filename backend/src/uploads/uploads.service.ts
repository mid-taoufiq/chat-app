import { BadRequestException, ForbiddenException, HttpException, Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import sharp from 'sharp'
import { randomUUID } from 'node:crypto'
import { DatabaseService } from '../database/database.service.ts'
import { UserInterface } from '../interfaces/user.interface.ts'
import { ChannelInterface } from '../interfaces/channel.interface.ts'

@Injectable()
export class UploadsService {
    private logger = new Logger(UploadsService.name)
    private readonly s3: S3Client
    private readonly bucket: string

    constructor(
        private readonly database: DatabaseService,
        config: ConfigService
    ) {
        this.bucket = config.getOrThrow<string>('S3_BUCKET')
        this.s3 = new S3Client({
            endpoint: config.getOrThrow<string>('S3_ENDPOINT'),
            region: config.get<string>('S3_REGION', 'us-east-1'),
            credentials: {
                accessKeyId: config.getOrThrow<string>('S3_ACCESS_KEY'),
                secretAccessKey: config.getOrThrow<string>('S3_SECRET_KEY'),
            },
            forcePathStyle: true,
        })
    }

    private detectMimetype(buffer: Buffer): string | undefined {
        if (buffer.toString('hex', 0, 3) === 'ffd8ff')
            return 'image/jpeg'
        if (buffer.toString('hex', 0, 8) === '89504e470d0a1a0a')
            return 'image/png'
        if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP')
            return 'image/webp'
        return undefined
    }

    private async parseAvatar(file: Express.Multer.File): Promise<Buffer> {
        if (!file)
            throw new BadRequestException('No file was sent')
        if (!this.detectMimetype(file.buffer))
            throw new BadRequestException('Only JPEG, PNG and WebP images are allowed')
        try {
            return await sharp(file.buffer, { limitInputPixels: 50_000_000 })
                .rotate()
                .resize(256, 256)
                .webp()
                .toBuffer()
        } catch {
            throw new BadRequestException('This image is broken or cannot be read')
        }
    }

    private async deleteFile(key: string) {
        try {
            await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }))
        } catch (error) {
            this.logger.error(`Error occurred while deleting ${key}:\n`, error)
        }
    }

    private async checkChannelOwner(channel_id: string, user_id: string) {
        const [channel] = await this.database.query<Pick<ChannelInterface, 'owner_id'>>(
            'SELECT owner_id FROM channels WHERE channel_id = $1',
            [channel_id]
        )
        if (!channel)
            throw new NotFoundException('Channel not found')
        if (channel.owner_id !== user_id)
            throw new ForbiddenException('Only the channel owner can change its picture')
    }

    async uploadUserAvatarService(user_id: string, file: Express.Multer.File) {
        const image = await this.parseAvatar(file)
        const key = `${user_id}/${randomUUID()}.webp`
        try {
            await this.s3.send(new PutObjectCommand({
                Bucket: this.bucket,
                Key: key,
                Body: image,
                ContentType: 'image/webp',
            }))
            const [old] = await this.database.query<Pick<UserInterface, 'user_avatar_url'>>(
                `UPDATE users SET user_avatar_url = $1
                WHERE user_id = $2
                RETURNING old.user_avatar_url`,
                [key, user_id]
            )
            if (old?.user_avatar_url)
                await this.deleteFile(old.user_avatar_url)
            return { key }
        } catch (error) {
            if (error instanceof BadRequestException)
                throw error
            this.logger.error('Error occurred while uploading the avatar:\n', error)
            throw new InternalServerErrorException('Something went wrong, try again later.')
        }
    }

    async deleteUserAvatarService(user_id: string) {
        try {
            const [old] = await this.database.query<Pick<UserInterface, 'user_avatar_url'>>(
                `UPDATE users SET user_avatar_url = NULL
                WHERE user_id = $1
                RETURNING old.user_avatar_url`,
                [user_id]
            )
            if (old?.user_avatar_url)
                await this.deleteFile(old.user_avatar_url)
            return { message: 'Avatar deleted successfully' }
        } catch (error) {
            this.logger.error('Error occurred while deleting the avatar:\n', error)
            throw new InternalServerErrorException('Something went wrong, try again later.')
        }
    }

    async uploadChannelAvatarService(channel_id: string, file: Express.Multer.File, user_id: string) {
        try {
            await this.checkChannelOwner(channel_id, user_id)
            const image = await this.parseAvatar(file)
            const key = `${channel_id}/${randomUUID()}.webp`
            await this.s3.send(new PutObjectCommand({
                Bucket: this.bucket,
                Key: key,
                Body: image,
                ContentType: 'image/webp',
            }))
            const [old] = await this.database.query<{ channel_avatar_url: string | null }>(
                `UPDATE channels SET channel_avatar_url = $1
                WHERE channel_id = $2 AND owner_id = $3
                RETURNING old.channel_avatar_url;`,
                [key, channel_id, user_id]
            )
            if (old?.channel_avatar_url)
                await this.deleteFile(old.channel_avatar_url)
            return { key }
        } catch (error) {
            if (error instanceof HttpException)
                throw error
            this.logger.error('Error occurred while uploading the avatar:\n', error)
            throw new InternalServerErrorException('Something went wrong, try again later.')
        }
    }

    async deleteChannelAvatarService(channel_id: string, user_id: string) {
        try {
            await this.checkChannelOwner(channel_id, user_id)
            const [old] = await this.database.query<Pick<ChannelInterface, 'channel_avatar_url'>>(
                `UPDATE channels SET channel_avatar_url = NULL
                WHERE channel_id = $1 AND owner_id = $2
                RETURNING old.channel_avatar_url`,
                [channel_id, user_id]
            )
            if (old?.channel_avatar_url)
                await this.deleteFile(old.channel_avatar_url)
            return { message: 'Avatar deleted successfully' }
        } catch (error) {
            if (error instanceof HttpException)
                throw error
            this.logger.error('Error occurred while deleting the avatar:\n', error)
            throw new InternalServerErrorException('Something went wrong, try again later.')
        }
    }
}
