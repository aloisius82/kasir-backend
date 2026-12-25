import {
    ArrayNotEmpty,
    IsBoolean,
    IsInt,
    IsOptional,
    IsString,
    Max,
    Min
} from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'

export class RestockRecommendationDto {
    @ApiPropertyOptional({
        example: 30,
        description: 'Periode analisa penjualan dalam hari (default 30)',
        minimum: 1,
        maximum: 365
    })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(365)
    hari?: number

    @ApiPropertyOptional({
        example: 30,
        description:
            'Target cakupan stok dalam hari. Saran restock = rata-rata penjualan harian x target - stok saat ini (default 30)',
        minimum: 1,
        maximum: 365
    })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(365)
    targetHari?: number

    @ApiPropertyOptional({
        example: 10,
        description:
            'Hanya analisa barang dengan stok saat ini <= nilai ini (default 10)',
        minimum: 0
    })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    stokMaksimal?: number

    @ApiPropertyOptional({
        example: 1,
        description: 'Batasi analisa pada satu kategori barang'
    })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    kategoriId?: number

    @ApiPropertyOptional({
        example: [12, 15],
        description:
            'Batasi analisa pada daftar ID barang. Bisa dikirim berulang atau dipisahkan koma.'
    })
    @IsOptional()
    @Transform(({ value }) =>
        value === undefined
            ? value
            : (Array.isArray(value) ? value : [value])
                  .flatMap((item) => String(item).split(','))
                  .map((item) => Number(item))
    )
    @ArrayNotEmpty()
    @IsInt({ each: true })
    @Min(1, { each: true })
    barangId?: number[]

    @ApiPropertyOptional({
        example: 20,
        description: 'Jumlah maksimum barang yang dianalisa (default 20)',
        minimum: 1,
        maximum: 100
    })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit?: number
}

export class SuggestKategoriDto {
    @ApiProperty({
        example: 'Indomie Goreng Special',
        description: 'Nama barang yang ingin ditentukan kategorinya'
    })
    @IsString()
    nama: string

    @ApiPropertyOptional({
        example: 'Mie instan goreng rasa ayam bawang 85g',
        description: 'Deskripsi barang (opsional, membantu akurasi)'
    })
    @IsOptional()
    @IsString()
    deskripsi?: string

    @ApiPropertyOptional({
        description:
            'Terapkan hasil ke data barang (hanya jika kategori cocok dengan kategori yang sudah ada)',
        default: false
    })
    @IsOptional()
    @IsBoolean()
    terapkan?: boolean
}

export class UpdateKategoriBarangDto {
    @ApiProperty({
        example: 12,
        description: 'ID barang yang kategorinya akan disarankan/diperbarui'
    })
    @Type(() => Number)
    @IsInt()
    barangId: number

    @ApiPropertyOptional({
        example: 'Indomie Goreng Special',
        description:
            'Override nama barang yang dikirim ke AI (default: nama barang dari database)'
    })
    @IsOptional()
    @IsString()
    nama?: string

    @ApiPropertyOptional({
        example: 'Mie instan goreng rasa ayam bawang 85g',
        description:
            'Override deskripsi barang yang dikirim ke AI (default: deskripsi dari database)'
    })
    @IsOptional()
    @IsString()
    deskripsi?: string

    @ApiPropertyOptional({
        description:
            'Terapkan hasil ke data barang (hanya jika kategori cocok dengan kategori yang sudah ada)',
        default: false
    })
    @IsOptional()
    @IsBoolean()
    terapkan?: boolean
}

export class KategorisasiBarangDto {
    @ApiPropertyOptional({
        oneOf: [
            { type: 'integer', example: 12 },
            { type: 'array', items: { type: 'integer' }, example: [12, 15] }
        ],
        description:
            'ID barang tunggal atau daftar ID barang. Jika tidak dikirim, semua barang aktif diproses.'
    })
    @IsOptional()
    @Type(() => Number)
    @IsInt({ each: true })
    @Min(1, { each: true })
    barangId?: number | number[]
}
