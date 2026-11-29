import { BadRequestException } from '@nestjs/common'
import { Test, TestingModule } from '@nestjs/testing'
import { Decimal } from '@prisma/client/runtime/library'
import { PrismaService } from '../prisma/prisma.service'
import { ReturBarangService } from './retur-barang.service'

describe('ReturBarangService', () => {
    let service: ReturBarangService
    let module: TestingModule
    let prisma: {
        returBarang: {
            findMany: jest.Mock
            findUnique: jest.Mock
            create: jest.Mock
            update: jest.Mock
            delete: jest.Mock
        }
        supplier: {
            findUnique: jest.Mock
        }
        barang: {
            findUnique: jest.Mock
            updateMany: jest.Mock
            update: jest.Mock
        }
        detailReturBarang: {
            deleteMany: jest.Mock
        }
        $transaction: jest.Mock
    }

    beforeEach(async () => {
        prisma = {
            returBarang: {
                findMany: jest.fn().mockResolvedValue([]),
                findUnique: jest.fn(),
                create: jest.fn().mockResolvedValue({ id: 1 }),
                update: jest.fn().mockResolvedValue({ id: 1 }),
                delete: jest.fn().mockResolvedValue({ id: 1 })
            },
            supplier: {
                findUnique: jest.fn().mockResolvedValue({ id: 5 })
            },
            barang: {
                findUnique: jest.fn().mockResolvedValue({
                    id: 10,
                    nama: 'Barang'
                }),
                updateMany: jest.fn().mockResolvedValue({ count: 1 }),
                update: jest.fn().mockResolvedValue({ id: 10 })
            },
            detailReturBarang: {
                deleteMany: jest.fn().mockResolvedValue({ count: 1 })
            },
            $transaction: jest.fn((callback) => callback(prisma))
        }
        module = await Test.createTestingModule({
            providers: [
                ReturBarangService,
                { provide: PrismaService, useValue: prisma }
            ]
        }).compile()
        service = module.get(ReturBarangService)
    })

    it('creates a return, deducts stock, and totals its details atomically', async () => {
        await service.create(7, {
            supplierId: 5,
            noReferensi: 'RET-001',
            details: [
                { barangId: 10, jumlah: 2, hargaBeli: 15000 },
                { barangId: 10, jumlah: 1, hargaBeli: 10000 }
            ]
        })

        expect(prisma.$transaction).toHaveBeenCalledTimes(1)
        expect(prisma.barang.updateMany).toHaveBeenCalledWith({
            where: { id: 10, qty: { gte: 3 } },
            data: { qty: { decrement: 3 } }
        })
        expect(prisma.returBarang.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    userId: 7,
                    supplierId: 5,
                    total: new Decimal(40000),
                    detailReturBarang: {
                        create: expect.arrayContaining([
                            expect.objectContaining({
                                barangId: 10,
                                jumlah: 2,
                                subtotal: new Decimal(30000)
                            }),
                            expect.objectContaining({
                                barangId: 10,
                                jumlah: 1,
                                subtotal: new Decimal(10000)
                            })
                        ])
                    }
                })
            })
        )
    })

    it('creates a return without a supplier', async () => {
        await service.create(7, {
            details: [{ barangId: 10, jumlah: 2, hargaBeli: 15000 }]
        })

        expect(prisma.supplier.findUnique).not.toHaveBeenCalled()
        expect(prisma.returBarang.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ supplierId: null })
            })
        )
    })

    it('rejects a return that exceeds stock without creating a record', async () => {
        prisma.barang.updateMany.mockResolvedValue({ count: 0 })

        await expect(
            service.create(7, {
                supplierId: 5,
                details: [{ barangId: 10, jumlah: 2, hargaBeli: 15000 }]
            })
        ).rejects.toBeInstanceOf(BadRequestException)

        expect(prisma.returBarang.create).not.toHaveBeenCalled()
    })

    it('replaces details and reverses the previous stock impact atomically', async () => {
        prisma.returBarang.findUnique.mockResolvedValue({
            id: 1,
            detailReturBarang: [
                { barangId: 10, jumlah: 2, hargaBeli: new Decimal(15000) }
            ]
        })

        await service.update(1, {
            details: [{ barangId: 10, jumlah: 3, hargaBeli: 12000 }]
        })

        expect(prisma.barang.update).toHaveBeenCalledWith({
            where: { id: 10 },
            data: { qty: { increment: 2 } }
        })
        expect(prisma.barang.updateMany).toHaveBeenCalledWith({
            where: { id: 10, qty: { gte: 3 } },
            data: { qty: { decrement: 3 } }
        })
        expect(prisma.returBarang.update).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 1 },
                data: expect.objectContaining({
                    total: new Decimal(36000),
                    detailReturBarang: expect.objectContaining({
                        deleteMany: {},
                        create: [
                            expect.objectContaining({
                                barangId: 10,
                                jumlah: 3
                            })
                        ]
                    })
                })
            })
        )
    })

    it('clears the supplier when updated with null', async () => {
        prisma.returBarang.findUnique.mockResolvedValue({
            id: 1,
            detailReturBarang: [
                { barangId: 10, jumlah: 2, hargaBeli: new Decimal(15000) }
            ]
        })

        await service.update(1, { supplierId: null })

        expect(prisma.supplier.findUnique).not.toHaveBeenCalled()
        expect(prisma.returBarang.update).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ supplierId: null })
            })
        )
    })

    it('restores stock and removes detail and header when deleting a return', async () => {
        prisma.returBarang.findUnique.mockResolvedValue({
            id: 1,
            detailReturBarang: [
                { barangId: 10, jumlah: 2, hargaBeli: new Decimal(15000) }
            ]
        })

        await service.remove(1)

        expect(prisma.barang.update).toHaveBeenCalledWith({
            where: { id: 10 },
            data: { qty: { increment: 2 } }
        })
        expect(prisma.detailReturBarang.deleteMany).toHaveBeenCalledWith({
            where: { returBarangId: 1 }
        })
        expect(prisma.returBarang.delete).toHaveBeenCalledWith({
            where: { id: 1 }
        })
    })
})
