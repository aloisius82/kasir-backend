import { ApiProperty } from '@nestjs/swagger'
import {
    IsDateString,
    IsInt,
    IsNumber,
    IsNotEmpty,
    IsOptional,
    IsString,
    Min
} from 'class-validator'

export class CreatePenerimaanBarangDetailDto {
    @ApiProperty({ example: 1 })
    @IsNotEmpty()
    @IsInt()
    @Min(1)
    barangId!: number
    @ApiProperty({ example: 1 })
    @IsNotEmpty()
    @IsInt()
    @Min(1)
    jumlah!: number
    @ApiProperty({ example: 15000 })
    @IsNotEmpty()
    @IsNumber()
    @Min(0)
    hargaBeli!: number

    @ApiProperty({ example: 'BATCH-01', required: false })
    @IsOptional()
    @IsString()
    batch?: string

    @ApiProperty({ example: '2025-12-31', required: false })
    @IsOptional()
    @IsDateString()
    expired?: string

    @ApiProperty({ example: 30000, required: false })
    @IsOptional()
    @IsNumber()
    subtotal?: number
}

export class AddPenerimaanBarangDetailDto extends CreatePenerimaanBarangDetailDto {
    @ApiProperty({ example: 1 })
    @IsNotEmpty()
    @IsInt()
    @Min(1)
    penerimaanId!: number
}

export class CreatePenerimaanBarangDto {
    // tanggal          DateTime           @default(now())
    //   userId           Int
    //   total            Decimal
    //   noReferensi      String?
    //   orderId          Int?
    //   pengirim         String?
    //   remark           String?
    //   status           StatusPenerimaan
    //   createdAt        DateTime           @default(now())
    //   updatedAt        DateTime           @updatedAt
    //   detailPenerimaan DetailPenerimaan[]
    @ApiProperty({ example: '2025-12-31' })
    @IsDateString()
    tanggal!: string

    @ApiProperty({ example: '0099/990009/0202' })
    @IsOptional()
    @IsString()
    noReferensi?: string

    @ApiProperty({ example: '121' })
    @IsNumber()
    orderId?: number

    @ApiProperty({ example: 1, required: false, nullable: true })
    @IsOptional()
    @IsInt()
    @Min(1)
    supplierId?: number | null

    @ApiProperty({ example: 'ORD-001' })
    @IsString()
    orderNo?: string

    @ApiProperty({ example: 'Budiman' })
    @IsString()
    pengirim?: string

    @ApiProperty({ example: 'semua barang sesuai' })
    @IsString()
    remark?: string

    @ApiProperty({ example: '30 hari', required: false, nullable: true })
    @IsOptional()
    @IsString()
    termin?: string | null

    @ApiProperty({ example: '2026-01-31', required: false, nullable: true })
    @IsOptional()
    @IsDateString()
    tanggalJatuhTempo?: string | null

    @ApiProperty({ example: 10000, required: false, default: 0 })
    @IsOptional()
    @IsNumber()
    biayaPengiriman?: number

    @ApiProperty({ example: 2500, required: false, default: 0 })
    @IsOptional()
    @IsNumber()
    biayaAdmin?: number

    @ApiProperty({ example: 5000, required: false, default: 0 })
    @IsOptional()
    @IsNumber()
    biayaLain?: number

    @ApiProperty({ example: 50000, required: false, nullable: true })
    @IsOptional()
    @IsNumber()
    pembayaran?: number | null

    @ApiProperty({ example: 'INV-2026-001', required: false, nullable: true })
    @IsOptional()
    @IsString()
    refTagihan?: string | null

    @ApiProperty({
        example: 'PAY-2026-001',
        required: false,
        nullable: true
    })
    @IsOptional()
    @IsString()
    refPembayaran?: string | null

    @ApiProperty({ example: '2026-01-15', required: false, nullable: true })
    @IsOptional()
    @IsDateString()
    tanggalPembayaran?: string | null

    @ApiProperty({ example: 'lunas', required: false, nullable: true })
    @IsOptional()
    @IsString()
    statusPembayaran?: string | null

    @ApiProperty({
        example: 'Dibayar melalui transfer',
        required: false,
        nullable: true
    })
    @IsOptional()
    @IsString()
    remarkPembayaran?: string | null

    @ApiProperty({
        example: 'cash',
        required: false,
        nullable: true,
        default: 'cash'
    })
    @IsOptional()
    @IsString()
    metode?: string | null

    @ApiProperty({ type: [CreatePenerimaanBarangDetailDto] })
    details!: CreatePenerimaanBarangDetailDto[]
}

export class UpdatePenerimaanBarangDto {
    @ApiProperty({ example: '2025-12-31', required: false })
    @IsOptional()
    @IsDateString()
    tanggal?: string

    @ApiProperty({ example: '0099/990009/0202', required: false, nullable: true })
    @IsOptional()
    @IsString()
    noReferensi?: string | null

    @ApiProperty({ example: 121, required: false, nullable: true })
    @IsOptional()
    @IsNumber()
    orderId?: number | null

    @ApiProperty({ example: 1, required: false, nullable: true })
    @IsOptional()
    @IsInt()
    @Min(1)
    supplierId?: number | null

    @ApiProperty({ example: 'Budiman', required: false, nullable: true })
    @IsOptional()
    @IsString()
    pengirim?: string | null

    @ApiProperty({
        example: 'semua barang sesuai',
        required: false,
        nullable: true
    })
    @IsOptional()
    @IsString()
    remark?: string | null

    @ApiProperty({ example: '30 hari', required: false, nullable: true })
    @IsOptional()
    @IsString()
    termin?: string | null

    @ApiProperty({ example: '2026-01-31', required: false, nullable: true })
    @IsOptional()
    @IsDateString()
    tanggalJatuhTempo?: string | null

    @ApiProperty({ example: 10000, required: false })
    @IsOptional()
    @IsNumber()
    biayaPengiriman?: number

    @ApiProperty({ example: 2500, required: false })
    @IsOptional()
    @IsNumber()
    biayaAdmin?: number

    @ApiProperty({ example: 5000, required: false })
    @IsOptional()
    @IsNumber()
    biayaLain?: number

    @ApiProperty({ example: 50000, required: false, nullable: true })
    @IsOptional()
    @IsNumber()
    pembayaran?: number | null

    @ApiProperty({ example: 'INV-2026-001', required: false, nullable: true })
    @IsOptional()
    @IsString()
    refTagihan?: string | null

    @ApiProperty({
        example: 'PAY-2026-001',
        required: false,
        nullable: true
    })
    @IsOptional()
    @IsString()
    refPembayaran?: string | null

    @ApiProperty({ example: '2026-01-15', required: false, nullable: true })
    @IsOptional()
    @IsDateString()
    tanggalPembayaran?: string | null

    @ApiProperty({ example: 'lunas', required: false, nullable: true })
    @IsOptional()
    @IsString()
    statusPembayaran?: string | null

    @ApiProperty({
        example: 'Dibayar melalui transfer',
        required: false,
        nullable: true
    })
    @IsOptional()
    @IsString()
    remarkPembayaran?: string | null

    @ApiProperty({ example: 'cash', required: false, nullable: true })
    @IsOptional()
    @IsString()
    metode?: string | null
}
