import { IsString, IsNotEmpty, MaxLength } from 'class-validator'

export class SearchChannelsValidator {
    @MaxLength(100, { message: 'Search must be at most 100 characters long' })
    @IsString({ message: 'Search must be a string' })
    @IsNotEmpty({ message: 'Search cannot be empty' })
    q!: string
}
