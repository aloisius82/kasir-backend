import { Test, TestingModule } from '@nestjs/testing'
import { NotFoundException } from '@nestjs/common'
import { StatusPenerimaan } from '@prisma/client'
import { Decimal } from '@prisma/client/runtime/library'
import { PrismaService } from '../prisma/prisma.service'
import { PenerimaanBarangService } from './penerimaan-barang.service'

describe('PenerimaanBarangService', () => {
    let service: PenerimaanBarangService
    let prisma: any

    const barangMock = {
        id: 10,
        nama: 'Test Barang',
        qty: 3,
        hpp: new Decimal(12000)
    }

    beforeEach(async () => {
        prisma = {
            penerimaan: {
                findMany: jest.fn().mockResolvedValue([]),
                findUnique: jest.fn().mockResolvedValue({
                    id: 1,
                    status: StatusPenerimaan.open,
                    total: new Decimal(10000)
                }),
                findUniqueOrThrow: jest.fn().mockResolvedValue({
                    id: 1,
                    total: new Decimal(10000),
                    supplier: null,
                    pembayaran: []
                }),
                create: jest.fn().mockResolvedValue({ id: 1 }),
                update: jest.fn().mockResolvedValue({ id: 1 })
            },
            order: {
                findFirst: jest.fn().mockResolvedValue(null),
                findUnique: jest.fn().mockResolvedValue(null)
            },
            barang: {
                findFirst: jest.fn().mockResolvedValue(barangMock),
                findMany: jest.fn().mockResolvedValue([barangMock]),
                findUnique: jest.fn().mockResolvedValue(barangMock),
                update: jest.fn().mockResolvedValue({ id: 10, qty: 5 })
            },
            detailPenerimaan: {
                create: jest.fn().mockResolvedValue({ id: 99 }),
                createMany: jest.fn().mockResolvedValue({ count: 1 })
            },
            pembayaranPenerimaan: {
                create: jest.fn().mockResolvedValue({ id: 1 }),
                createMany: jest.fn().mockResolvedValue({ count: 1 }),
                findMany: jest.fn().mockResolvedValue([]),
                findUnique: jest.fn().mockResolvedValue(null),
                delete: jest.fn().mockResolvedValue({}),
                aggregate: jest.fn().mockResolvedValue({
                    _sum: { jumlah: null }
                })
            },
            $transaction: jest.fn((cb) => cb(prisma))
        }

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                PenerimaanBarangService,
                { provide: PrismaService, useValue: prisma }
            ]
        }).compile()

        service = module.get<PenerimaanBarangService>(PenerimaanBarangService)
    })

    it('should be defined', () => {
        expect(service).toBeDefined()
    })

    // ── findAll ──────────────────────────────────────────────────────────

    it('should return all receipts when no search query is provided', async () => {
        await service.findAll({})

        expect(prisma.penerimaan.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: undefined,
                include: expect.objectContaining({
                    user: { select: { username: true } },
                    supplier: true
                }),
                orderBy: { tanggal: 'desc' }
            })
        )
    })

    it('should filter receipts by reference, sender, remark, or supplier', async () => {
        await service.findAll({ q: 'barang' })

        expect(prisma.penerimaan.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    OR: [
                        { noReferensi: { contains: 'barang' } },
                        { pengirim: { contains: 'barang' } },
                        { remark: { contains: 'barang' } },
                        { supplier: { is: { nama: { contains: 'barang' } } } }
                    ]
                }
            })
        )
    })

    // ── findOne ──────────────────────────────────────────────────────────

    it('should return a receipt by id with its details', async () => {
        await service.findOne(1)

        expect(prisma.penerimaan.findUnique).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 1 },
                include: expect.objectContaining({
                    user: { select: { username: true } },
                    supplier: true,
                    detailPenerimaan: expect.any(Object)
                })
            })
        )
    })

    it('should throw NotFoundException when the receipt does not exist', async () => {
        prisma.penerimaan.findUnique.mockResolvedValue(null)

        await expect(service.findOne(999)).rejects.toThrow(NotFoundException)
    })

    // ── update ───────────────────────────────────────────────────────────

    it('should update only fields provided in the payload (inside transaction)', async () => {
        await service.update(1, {
            remark: 'Barang diterima lengkap',
            termin: '30 hari',
            metode: 'transfer',
            biayaAdmin: 1500
        })

        expect(prisma.$transaction).toHaveBeenCalledTimes(1)
        expect(prisma.penerimaan.update).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 1 },
                data: expect.objectContaining({
                    remark: 'Barang diterima lengkap',
                    termin: '30 hari',
                    metode: 'transfer',
                    biayaAdmin: 1500
                })
            })
        )
    })

    it('should allow clearing optional fields with null', async () => {
        await service.update(1, {
            noReferensi: null,
            tanggalJatuhTempo: null,
            refTagihan: null,
            termin: null,
            metode: null
        })

        expect(prisma.penerimaan.update).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 1 },
                data: expect.objectContaining({
                    noReferensi: null,
                    tanggalJatuhTempo: null,
                    refTagihan: null,
                    termin: null,
                    metode: null
                })
            })
        )
    })

    it('should throw NotFoundException when updating with an unknown orderId', async () => {
        await expect(service.update(1, { orderId: 999 })).rejects.toThrow(
            NotFoundException
        )

        expect(prisma.penerimaan.update).not.toHaveBeenCalled()
    })

    it('should allow clearing orderId with null on update', async () => {
        await service.update(1, { orderId: null })

        expect(prisma.order.findUnique).not.toHaveBeenCalled()
        expect(prisma.penerimaan.update).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 1 },
                data: expect.objectContaining({ orderId: null })
            })
        )
    })

    it('should link an existing order on update', async () => {
        prisma.order.findUnique.mockResolvedValue({ id: 5 })

        await service.update(1, { orderId: 5 })

        expect(prisma.penerimaan.update).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 1 },
                data: expect.objectContaining({ orderId: 5 })
            })
        )
    })

    it('should sync legacy flat payment to the payment table on update', async () => {
        prisma.pembayaranPenerimaan.findMany.mockResolvedValue([])

        await service.update(1, {
            pembayaran: 7500,
            tanggalPembayaran: '2025-01-15',
            metode: 'transfer'
        })

        expect(prisma.pembayaranPenerimaan.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    penerimaanId: 1,
                    jumlah: new Decimal(7500),
                    metode: 'transfer'
                })
            })
        )
    })

    // ── create ───────────────────────────────────────────────────────────

    it('should create penerimaan and apply stock for each detail atomically', async () => {
        const data = {
            tanggal: '2025-01-01',
            supplierId: 3,
            remark: 'Barang datang',
            details: [
                {
                    barangId: 10,
                    jumlah: 2,
                    hargaBeli: 15000,
                    expired: '2025-12-31',
                    batch: 'BATCH-01'
                }
            ]
        }

        await service.create(7, data as any)

        expect(prisma.$transaction).toHaveBeenCalledTimes(1)
        expect(prisma.penerimaan.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    userId: 7,
                    supplierId: 3,
                    remark: 'Barang datang',
                    termin: null,
                    metode: 'cash',
                    status: StatusPenerimaan.open,
                    tanggalJatuhTempo: null,
                    biayaPengiriman: 0,
                    biayaAdmin: 0,
                    biayaLain: 0,
                    refTagihan: null
                })
            })
        )

        expect(prisma.detailPenerimaan.createMany).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.arrayContaining([
                    expect.objectContaining({
                        penerimaanId: 1,
                        barangId: 10,
                        jumlah: 2
                    })
                ])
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
    })

    it('should allow a null orderId when creating a receipt', async () => {
        await service.create(7, {
            tanggal: '2025-01-01',
            orderId: null,
            details: []
        })

        expect(prisma.penerimaan.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ orderId: null })
            })
        )
    })

    it('should create a fully paid receipt with status lunas', async () => {
        await service.create(7, {
            tanggal: '2025-01-01',
            supplierId: 1,
            pembayaran: 30000,
            metode: 'cash',
            details: [{ barangId: 10, jumlah: 2, hargaBeli: 15000 }]
        } as any)

        expect(prisma.penerimaan.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    status: StatusPenerimaan.lunas
                })
            })
        )

        expect(prisma.pembayaranPenerimaan.createMany).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.arrayContaining([
                    expect.objectContaining({
                        penerimaanId: 1,
                        jumlah: new Decimal(30000)
                    })
                ])
            })
        )
    })

    it('should persist payment list when pembayaranList is provided', async () => {
        await service.create(7, {
            tanggal: '2025-01-01',
            supplierId: 1,
            pembayaranList: [
                { jumlah: 10000, metode: 'cash' },
                { jumlah: 5000, metode: 'transfer', refPembayaran: 'PAY-001' }
            ],
            details: [{ barangId: 10, jumlah: 1, hargaBeli: 15000 }]
        } as any)

        expect(prisma.pembayaranPenerimaan.createMany).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.arrayContaining([
                    expect.objectContaining({ jumlah: new Decimal(10000) }),
                    expect.objectContaining({ jumlah: new Decimal(5000) })
                ])
            })
        )
    })

    it('should create a payment and close the receipt when termin 0 sends refPembayaran', async () => {
        await service.create(7, {
            tanggal: '2025-01-01',
            supplierId: 1,
            termin: 'termin 0 hari',
            metode: 'transfer',
            pembayaran: 5000,
            refPembayaran: 'PAY-001',
            details: [{ barangId: 10, jumlah: 2, hargaBeli: 15000 }]
        } as any)

        expect(prisma.penerimaan.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    termin: 'termin 0 hari',
                    metode: 'transfer',
                    status: StatusPenerimaan.close
                })
            })
        )

        expect(prisma.pembayaranPenerimaan.createMany).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.arrayContaining([
                    expect.objectContaining({
                        penerimaanId: 1,
                        jumlah: new Decimal(5000),
                        refPembayaran: 'PAY-001'
                    })
                ])
            })
        )
    })

    it('should close the receipt when termin is a plain zero and metode is cash', async () => {
        await service.create(7, {
            tanggal: '2025-01-01',
            termin: '0',
            metode: 'cash',
            details: [{ barangId: 10, jumlah: 1, hargaBeli: 15000 }]
        } as any)

        expect(prisma.penerimaan.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    status: StatusPenerimaan.close
                })
            })
        )
    })

    it('should keep the receipt open when termin 0 has no payment reference', async () => {
        await service.create(7, {
            tanggal: '2025-01-01',
            termin: 'termin 0 hari',
            metode: 'transfer',
            details: [{ barangId: 10, jumlah: 1, hargaBeli: 15000 }]
        } as any)

        expect(prisma.penerimaan.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    status: StatusPenerimaan.open
                })
            })
        )
        expect(prisma.pembayaranPenerimaan.createMany).not.toHaveBeenCalled()
    })

    it('should prefer lunas when a termin 0 receipt is fully paid', async () => {
        await service.create(7, {
            tanggal: '2025-01-01',
            termin: 'termin 0 hari',
            metode: 'transfer',
            pembayaran: 30000,
            refPembayaran: 'PAY-002',
            details: [{ barangId: 10, jumlah: 2, hargaBeli: 15000 }]
        } as any)

        expect(prisma.penerimaan.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    status: StatusPenerimaan.lunas
                })
            })
        )
    })

    it('should refresh the receipt status after creating payments', async () => {
        prisma.pembayaranPenerimaan.aggregate.mockResolvedValue({
            _sum: { jumlah: new Decimal(30000) }
        })

        await service.create(7, {
            tanggal: '2025-01-01',
            pembayaran: 30000,
            refPembayaran: 'PAY-003',
            details: [{ barangId: 10, jumlah: 2, hargaBeli: 15000 }]
        } as any)

        expect(prisma.penerimaan.update).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 1 },
                data: { status: StatusPenerimaan.lunas }
            })
        )
    })

    it('should throw NotFoundException when orderId does not exist', async () => {
        prisma.order.findFirst.mockResolvedValue(null)

        await expect(
            service.create(7, {
                tanggal: '2025-01-01',
                orderId: 999,
                details: [{ barangId: 10, jumlah: 1, hargaBeli: 5000 }]
            } as any)
        ).rejects.toThrow(NotFoundException)

        expect(prisma.penerimaan.create).not.toHaveBeenCalled()
    })

    it('should link the resolved order instead of the raw orderId', async () => {
        prisma.order.findFirst.mockResolvedValue({ id: 5 })

        await service.create(7, {
            tanggal: '2025-01-01',
            orderId: 5,
            details: [{ barangId: 10, jumlah: 1, hargaBeli: 5000 }]
        } as any)

        expect(prisma.penerimaan.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ orderId: 5 })
            })
        )
    })

    it('should throw NotFoundException when barang does not exist', async () => {
        prisma.barang.findMany.mockResolvedValue([])

        await expect(
            service.create(7, {
                tanggal: '2025-01-01',
                details: [{ barangId: 999, jumlah: 1, hargaBeli: 5000 }]
            } as any)
        ).rejects.toThrow(NotFoundException)
    })

    // ── createDetail ─────────────────────────────────────────────────────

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
        expect(prisma.penerimaan.update).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 1 },
                data: { total: { increment: new Decimal(30000) } }
            })
        )
    })

    it('should throw NotFoundException when the receipt does not exist (createDetail)', async () => {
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

    // ── addPembayaran ────────────────────────────────────────────────────

    it('should add a payment and refresh the receipt status', async () => {
        prisma.penerimaan.findUnique.mockResolvedValue({
            id: 1,
            status: StatusPenerimaan.open,
            total: new Decimal(10000)
        })
        prisma.pembayaranPenerimaan.aggregate.mockResolvedValue({
            _sum: { jumlah: new Decimal(10000) }
        })
        prisma.penerimaan.findUniqueOrThrow.mockResolvedValue({
            id: 1,
            total: new Decimal(10000),
            supplier: null,
            pembayaran: [
                {
                    jumlah: new Decimal(10000),
                    tanggal: new Date(),
                    refPembayaran: null,
                    remark: null,
                    namaPembayar: null
                }
            ]
        })

        await service.addPembayaran(1, { jumlah: 10000, metode: 'cash' }, 7)

        expect(prisma.pembayaranPenerimaan.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    penerimaanId: 1,
                    jumlah: new Decimal(10000),
                    userId: 7
                })
            })
        )
        expect(prisma.penerimaan.findUniqueOrThrow).toHaveBeenCalledWith({
            where: { id: 1 },
            include: expect.objectContaining({
                user: { select: { username: true } },
                supplier: true
            })
        })

        expect(prisma.penerimaan.update).toHaveBeenCalledWith(
            expect.objectContaining({
                data: { status: StatusPenerimaan.lunas }
            })
        )
    })

    // ── removePembayaran ─────────────────────────────────────────────────

    it('should delete a payment and revert the receipt status', async () => {
        prisma.pembayaranPenerimaan.findUnique.mockResolvedValue({
            id: 5,
            penerimaanId: 1
        })
        prisma.penerimaan.findUnique.mockResolvedValue({
            id: 1,
            status: StatusPenerimaan.lunas,
            total: new Decimal(10000)
        })
        prisma.pembayaranPenerimaan.aggregate.mockResolvedValue({
            _sum: { jumlah: new Decimal(0) }
        })
        prisma.penerimaan.findUniqueOrThrow.mockResolvedValue({
            id: 1,
            total: new Decimal(10000),
            supplier: null,
            pembayaran: []
        })

        await service.removePembayaran(1, 5)

        expect(prisma.pembayaranPenerimaan.delete).toHaveBeenCalledWith({
            where: { id: 5 }
        })

        expect(prisma.penerimaan.update).toHaveBeenCalledWith(
            expect.objectContaining({
                data: { status: StatusPenerimaan.open }
            })
        )
    })

    it('should throw NotFoundException when removing a payment that does not belong to the receipt', async () => {
        prisma.pembayaranPenerimaan.findUnique.mockResolvedValue({
            id: 5,
            penerimaanId: 999
        })

        await expect(service.removePembayaran(1, 5)).rejects.toThrow(
            NotFoundException
        )
    })
})
