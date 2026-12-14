import { IsString, IsNotEmpty, MinLength, MaxLength, Matches, IsEmail } from 'class-validator'

export class RegisterValidator {
    @Matches(/^[^@]*$/, { message: 'Username cannot contain @' })
    @IsString({ message: 'Username must be a string' })
    @IsNotEmpty({ message: 'Username is required' })
    username!: string

    @MaxLength(255, { message: 'Email must be at most 255 characters long' })
    @IsEmail({}, { message: 'Email must be a valid email address' })
    @IsString({ message: 'Email must be a string' })
    @IsNotEmpty({ message: 'Email is required' })
    email!: string

    @Matches(/(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`])/, { message: 'Password must contain at least 1 special character' })
    @Matches(/(?=.*\d)/, { message: 'Password must contain at least 1 number' })
    @Matches(/(?=.*[A-Z])/, { message: 'Password must contain at least 1 uppercase letter' })
    @Matches(/(?=.*[a-z])/, { message: 'Password must contain at least 1 lowercase letter' })
    @MinLength(8, { message: 'Password must be at least 8 characters long' })
    @IsString({ message: 'Password must be a string' })
    @IsNotEmpty({ message: 'Password is required' })
    password!: string
}