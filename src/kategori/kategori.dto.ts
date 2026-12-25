import {
    IsString,
    IsOptional,
    IsInt,
    IsBoolean,
    Min,
    MaxLength
} from 'class-validator'
import { PartialType } from '@nestjs/swagger'

export class CreateKategoriDto {
    @IsString()
    @MaxLength(30)
    kode: string

    @IsString()
    @MaxLength(100)
    nama: string

    @IsOptional()
    @IsInt()
    @Min(1)
    parentId?: number

    @IsOptional()
    @IsInt()
    sortOrder?: number

    @IsOptional()
    @IsBoolean()
    isActive?: boolean
}

export class UpdateKategoriDto extends PartialType(CreateKategoriDto) {}

export class UpdateKategoriStatusDto {
    @IsBoolean()
    isActive: boolean
}
