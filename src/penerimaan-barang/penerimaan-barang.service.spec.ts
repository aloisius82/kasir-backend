import { Test, TestingModule } from '@nestjs/testing'
import { NotFoundException } from '@nestjs/common'
import { StatusPenerimaan } from '@prisma/client'
import { Decimal } from '@prisma/client/runtime/library'
import { PrismaService } from '../prisma/prisma.service'
import { PenerimaanBarangService } from './penerimaan-barang.service'

describe('PenerimaanBarangService', () => {
    let service: PenerimaanBarangService
    let prisma: {
        penerimaan: {
            findMany: jest.Mock
            create: jest.Mock
            update: jest.Mock
            findFirst: jest.Mock
            findUnique: jest.Mock
        }
        order: {
            findFirst: jest.Mock
        }
        barang: {
            findFirst: jest.Mock
            findUnique: jest.Mock
            update: jest.Mock
        }
        detailPenerimaan: {
            create: jest.Mock
        },
        $transaction: jest.Mock
    }

    beforeEach(async () => {
        prisma = {
            penerimaan: {
                findMany: jest.fn().mockResolvedValue([]),
                create: jest.fn().mockResolvedValue({ id: 1 }),
                update: jest.fn().mockResolvedValue({ id: 1 }),
                findFirst: jest.fn().mockResolvedValue({ id: 1 }),
                findUnique: jest.fn().mockResolvedValue({
                    id: 1,
                    total: new Decimal(10000)
                })
            },
            order: {
                findFirst: jest.fn().mockResolvedValue(null)
            },
            barang: {
                findFirst: jest.fn().mockResolvedValue({
                    id: 10,
                    qty: 3,
                    hpp: new Decimal(12000)
                }),
                findUnique: jest.fn().mockResolvedValue({
                    id: 10,
                    qty: 3,
                    hpp: new Decimal(12000)
                }),
                update: jest.fn().mockResolvedValue({ id: 10, qty: 5 })
            },
            detailPenerimaan: {
                create: jest.fn().mockResolvedValue({ id: 99 })
            },
            $transaction: jest.fn((callback) => callback(prisma))
        }

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                PenerimaanBarangService,
                {
                    provide: PrismaService,
                    useValue: prisma
                }
            ]
        }).compile()

        service = module.get<PenerimaanBarangService>(PenerimaanBarangService)
    })

    it('should be defined', () => {
        expect(service).toBeDefined()
    })

    it('should return all receipts when no search query is provided', async () => {
        await service.findAll({})

        expect(prisma.penerimaan.findMany).toHaveBeenCalledWith({
            where: undefined,
            include: { detailPenerimaan: true, user: true, supplier: true },
            orderBy: { tanggal: 'desc' }
        })
    })

    it('should filter receipts by reference, sender, remark, or supplier', async () => {
        await service.findAll({ q: 'barang' })

        expect(prisma.penerimaan.findMany).toHaveBeenCalledWith({
            where: {
                OR: [
                    { noReferensi: { contains: 'barang' } },
                    { pengirim: { contains: 'barang' } },
                    { remark: { contains: 'barang' } },
                    { supplier: { is: { nama: { contains: 'barang' } } } }
                ]
            },
            include: { detailPenerimaan: true, user: true, supplier: true },
            orderBy: { tanggal: 'desc' }
        })
    })

    it('should return a receipt by id with its details and user', async () => {
        await service.findOne(1)

        expect(prisma.penerimaan.findUnique).toHaveBeenCalledWith({
            where: { id: 1 },
            include: {
                detailPenerimaan: {
                    include: {
                        barang: {
                            select: { nama: true, barcode: true }
                        }
                    }
                },
                user: false,
                supplier: true
            }
        })
    })

    it('should throw NotFoundException when the receipt does not exist', async () => {
        prisma.penerimaan.findUnique.mockResolvedValue(null)

        await expect(service.findOne(999)).rejects.toThrow(NotFoundException)
    })

    it('should update only fields provided in the payload', async () => {
        const data = {
            remark: 'Barang diterima lengkap',
            termin: '30 hari',
            metode: 'transfer',
            biayaAdmin: 1500,
            pembayaran: 7500,
            tanggalPembayaran: '2025-01-15'
        }

        await service.update(1, data)

        expect(prisma.penerimaan.update).toHaveBeenCalledWith({
            where: { id: 1 },
            data: {
                remark: 'Barang diterima lengkap',
                termin: '30 hari',
                metode: 'transfer',
                biayaAdmin: 1500,
                pembayaran: 7500,
                tanggalPembayaran: new Date('2025-01-15')
            },
            include: { supplier: true }
        })
    })

    it('should allow clearing optional fields with null', async () => {
        await service.update(1, {
            noReferensi: null,
            tanggalJatuhTempo: null,
            refPembayaran: null,
            pembayaran: null,
            termin: null,
            metode: null
        })

        expect(prisma.penerimaan.update).toHaveBeenCalledWith({
            where: { id: 1 },
            data: {
                noReferensi: null,
                tanggalJatuhTempo: null,
                refPembayaran: null,
                pembayaran: null,
                termin: null,
                metode: null
            },
            include: { supplier: true }
        })
    })

    it('should set or clear supplier when updating a receipt', async () => {
        await service.update(1, { supplierId: 3 })
        expect(prisma.penerimaan.update).toHaveBeenCalledWith({
            where: { id: 1 },
            data: { supplierId: 3 },
            include: { supplier: true }
        })

        prisma.penerimaan.update.mockClear()
        await service.update(1, { supplierId: null })
        expect(prisma.penerimaan.update).toHaveBeenCalledWith({
            where: { id: 1 },
            data: { supplierId: null },
            include: { supplier: true }
        })
    })

    it('should create penerimaan and update stock for each detail', async () => {
        const data = {
            tanggal: '2025-01-01',
            supplierId: 3,
            remark: 'Barang datang',
            details: [
                {
                    barangId: 10,
                    jumlah: 2,
                    hargaBeli: new Decimal(15000),
                    expired: '2025-12-31',
                    batch: 'BATCH-01'
                }
            ]
        }

        await service.create(7, data as any)

        expect(prisma.penerimaan.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    userId: 7,
                    supplierId: 3,
                    remark: 'Barang datang',
                    termin: null,
                    metode: 'cash',
                    tanggalJatuhTempo: null,
                    biayaPengiriman: 0,
                    biayaAdmin: 0,
                    biayaLain: 0,
                    refTagihan: null,
                    refPembayaran: null,
                    tanggalPembayaran: null,
                    statusPembayaran: null,
                    remarkPembayaran: null,
                    status: StatusPenerimaan.open
                })
            })
        )

        expect(prisma.detailPenerimaan.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    penerimaanId: 1,
                    barangId: 10,
                    jumlah: 2
                })
            })
        )

        expect(prisma.barang.update).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 10 },
                data: expect.objectContaining({
                    qty: 5,
                    hargaBeliTerakhir: new Decimal(15000)
                })
            })
        )

        expect(prisma.penerimaan.update).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 1 },
                data: expect.objectContaining({
                    total: expect.any(Decimal)
                })
            })
        )
    })

    it('should persist the payment and cost fields', async () => {
        await service.create(7, {
            tanggal: '2025-01-01',
            tanggalJatuhTempo: '2025-02-01',
            biayaPengiriman: 10000,
            biayaAdmin: 2500,
            biayaLain: 5000,
            pembayaran: 17500,
            refTagihan: 'INV-001',
            refPembayaran: 'PAY-001',
            tanggalPembayaran: '2025-01-15',
            statusPembayaran: 'lunas',
            remarkPembayaran: 'Dibayar melalui transfer',
            termin: '60 hari',
            metode: 'transfer',
            details: []
        })

        expect(prisma.penerimaan.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    tanggalJatuhTempo: new Date('2025-02-01'),
                    biayaPengiriman: 10000,
                    biayaAdmin: 2500,
                    biayaLain: 5000,
                    pembayaran: 17500,
                    refTagihan: 'INV-001',
                    refPembayaran: 'PAY-001',
                    tanggalPembayaran: new Date('2025-01-15'),
                    statusPembayaran: 'lunas',
                    remarkPembayaran: 'Dibayar melalui transfer',
                    termin: '60 hari',
                    metode: 'transfer'
                })
            })
        )
    })

    it('should preserve null metode when creating a receipt', async () => {
        await service.create(7, {
            tanggal: '2025-01-01',
            metode: null,
            supplierId: null,
            details: []
        })

        expect(prisma.penerimaan.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    metode: null,
                    supplierId: null
                })
            })
        )
    })

    it('should throw NotFoundException when barang does not exist', async () => {
        prisma.barang.findFirst.mockResolvedValue(null)

        await expect(
            service.create(7, {
                tanggal: '2025-01-01',
                details: [
                    {
                        barangId: 999,
                        jumlah: 1,
                        hargaBeli: new Decimal(5000)
                    }
                ]
            } as any)
        ).rejects.toThrow(NotFoundException)
    })

    it('should add detail, update stock and increment receipt total atomically', async () => {
        const payload = {
            penerimaanId: 1,
            barangId: 10,
            jumlah: 2,
            hargaBeli: 15000,
            batch: 'BATCH-01',
            expired: '2025-12-31'
        }

        await service.createDetail(payload)

        expect(prisma.$transaction).toHaveBeenCalledTimes(1)
        expect(prisma.detailPenerimaan.create).toHaveBeenCalledWith({
            data: {
                penerimaanId: 1,
                barangId: 10,
                jumlah: 2,
                hargaBeli: new Decimal(15000),
                subtotal: new Decimal(30000),
                batch: 'BATCH-01',
                expired: new Date('2025-12-31')
            }
        })
        expect(prisma.barang.update).toHaveBeenCalledWith({
            where: { id: 10 },
            data: {
                qty: 5,
                hargaBeliTerakhir: new Decimal(15000),
                hpp: new Decimal(13200)
            }
        })
        expect(prisma.penerimaan.update).toHaveBeenCalledWith({
            where: { id: 1 },
            data: { total: { increment: new Decimal(30000) } }
        })
    })

    it('should throw NotFoundException when the receipt does not exist', async () => {
        prisma.penerimaan.findUnique.mockResolvedValue(null)

        await expect(
            service.createDetail({
                penerimaanId: 999,
                barangId: 10,
                jumlah: 2,
                hargaBeli: 15000
            })
        ).rejects.toThrow(NotFoundException)
    })
})
