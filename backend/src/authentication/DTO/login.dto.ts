import { IsString, IsNotEmpty } from 'class-validator'

export class LoginValidator {
    // Accepts either the username or the email
    @IsString({ message: 'Username or email must be a string' })
    @IsNotEmpty({ message: 'Username or email is required' })
    username!: string

    @IsString({ message: 'Password must be a string' })
    @IsNotEmpty({ message: 'Password is required' })
    password!: string
}
