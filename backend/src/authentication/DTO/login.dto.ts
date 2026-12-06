import { IsString, IsEmail, IsNotEmpty, MinLength, Matches } from 'class-validator'

export class LoginValidator {
    @IsString({ message: 'Username must be a string' })
    @IsNotEmpty({ message: 'Username is required' })
    username!: string

    @IsString({ message: 'Password must be a string' })
    @IsNotEmpty({ message: 'Password is required' })
    password!: string
}