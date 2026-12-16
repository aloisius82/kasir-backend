import {
    IsBoolean,
    IsInt,
    IsOptional,
    IsString,
    Max,
    Min
} from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'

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
