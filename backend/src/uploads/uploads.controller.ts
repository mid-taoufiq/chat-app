import { Controller, Delete, Post, UploadedFile, UseGuards, UseInterceptors, UsePipes, Body } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { AuthGuard } from '../guards/jwt.guard.ts'
import { User } from '../decoratores/user.decorator.ts'
import { HttpValidationPipe } from '../pipes/validation.pipes.ts'
import { ChannelAvatarValidator } from './dto/channel-avatar.dto.ts'
import { UploadsService } from './uploads.service.ts'

const MAX_AVATAR_SIZE = 10 * 1024 * 1024

@UsePipes(HttpValidationPipe)
@Controller('uploads')
export class UploadsController {
    constructor(private readonly uploadsService: UploadsService) {}

    @Post('user/avatar')
    @UseGuards(AuthGuard)
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_AVATAR_SIZE } }))
    uploadUserAvatar(@UploadedFile() file: Express.Multer.File, @User('user_id') user_id: string) {
        return this.uploadsService.uploadUserAvatarService(user_id, file)
    }
    
    @Delete('user/avatar')
    @UseGuards(AuthGuard)
    deleteUserAvatar(@User('user_id') user_id: string) {
        return this.uploadsService.deleteUserAvatarService(user_id)
    }

    @Post('channel/avatar')
    @UseGuards(AuthGuard)
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_AVATAR_SIZE } }))
    uploadChannelAvatar(@UploadedFile() file: Express.Multer.File, @Body() dto: ChannelAvatarValidator, @User('user_id') user_id: string) {
        return this.uploadsService.uploadChannelAvatarService(dto.channel_id, file, user_id)
    }

    @Delete('channel/avatar')
    @UseGuards(AuthGuard)
    deleteChannelAvatar(@Body() dto: ChannelAvatarValidator, @User('user_id') user_id: string) {
        return this.uploadsService.deleteChannelAvatarService(dto.channel_id, user_id)
    }
}
