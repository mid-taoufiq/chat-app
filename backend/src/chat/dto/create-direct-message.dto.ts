import { IsUUID } from 'class-validator'

export class CreateDirectMessageValidator {
    @IsUUID('all', { message: 'User id must be a valid UUID' })
    user_id!: string
}
