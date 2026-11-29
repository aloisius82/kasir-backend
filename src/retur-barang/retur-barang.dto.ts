import { ApiProperty, PartialType } from '@nestjs/swagger'
import {
    ArrayMinSize,
    IsArray,
    IsDateString,
    IsInt,
    IsNumber,
    IsOptional,
    IsString,
    Min,
    ValidateNested
} from 'class-validator'
import { Type } from 'class-transformer'

export class CreateDetailReturBarangDto {
    @ApiProperty({ example: 1 })
    @IsInt()
    @Min(1)
    barangId!: number

    @ApiProperty({ example: 2 })
    @IsInt()
    @Min(1)
    jumlah!: number

    @ApiProperty({ example: 15000 })
    @IsNumber()
    @Min(0)
    hargaBeli!: number
}

export class CreateReturBarangDto {
    @ApiProperty({ example: 1, required: false, nullable: true })
    @IsOptional()
    @IsInt()
    @Min(1)
    supplierId?: number | null

    @ApiProperty({ example: '2026-11-08', required: false })
    @IsOptional()
    @IsDateString()
    tanggal?: string

    @ApiProperty({ example: 'RET-2026-001', required: false })
    @IsOptional()
    @IsString()
    noReferensi?: string

    @ApiProperty({ example: 'Barang rusak saat diterima', required: false })
    @IsOptional()
    @IsString()
    remark?: string

    @ApiProperty({ type: [CreateDetailReturBarangDto] })
    @IsArray()
    @ArrayMinSize(1)
    @ValidateNested({ each: true })
    @Type(() => CreateDetailReturBarangDto)
    details!: CreateDetailReturBarangDto[]
}

export class UpdateReturBarangDto extends PartialType(CreateReturBarangDto) {}
