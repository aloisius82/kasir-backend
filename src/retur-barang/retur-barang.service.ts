import {
    BadRequestException,
    Injectable,
    NotFoundException
} from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { Decimal } from '@prisma/client/runtime/library'
import { PrismaService } from '../prisma/prisma.service'
import {
    CreateReturBarangDto,
    CreateDetailReturBarangDto,
    UpdateReturBarangDto
} from './retur-barang.dto'

type ReturDetailInput = Pick<
    CreateDetailReturBarangDto,
    'barangId' | 'jumlah'
> & { hargaBeli: number | Decimal }

@Injectable()
export class ReturBarangService {
    constructor(private readonly prisma: PrismaService) {}

    async findAll({ q }: { q?: string }) {
        return this.prisma.returBarang.findMany({
            where: q
                ? {
                      OR: [
                          { noReferensi: { contains: q } },
                          { remark: { contains: q } },
                          { supplier: { is: { nama: { contains: q } } } }
                      ]
                  }
                : undefined,
            include: {
                detailReturBarang: true,
                supplier: { select: { id: true, nama: true } },
                user: { select: { id: true, username: true } }
            },
            orderBy: { tanggal: 'desc' }
        })
    }

    async findOne(id: number) {
        const retur = await this.prisma.returBarang.findUnique({
            where: { id },
            include: {
                detailReturBarang: {
                    include: {
                        barang: {
                            select: { id: true, nama: true, barcode: true }
                        }
                    }
                },
                supplier: true,
                user: { select: { id: true, username: true } }
            }
        })

        if (!retur) {
            throw new NotFoundException(
                `Retur barang dengan id ${id} tidak ditemukan`
            )
        }

        return retur
    }

    async create(userId: number, data: CreateReturBarangDto) {
        return this.prisma.$transaction(async (tx) => {
            if (
                data.supplierId !== undefined &&
                data.supplierId !== null
            ) {
                const supplier = await tx.supplier.findUnique({
                    where: { id: data.supplierId },
                    select: { id: true }
                })

                if (!supplier) {
                    throw new NotFoundException(
                        `Supplier dengan id ${data.supplierId} tidak ditemukan`
                    )
                }
            }

            const total = await this.deductStock(tx, data.details)

            const createData: Prisma.ReturBarangUncheckedCreateInput = {
                tanggal: data.tanggal ? new Date(data.tanggal) : new Date(),
                userId,
                supplierId: data.supplierId ?? null,
                noReferensi: data.noReferensi ?? null,
                remark: data.remark ?? null,
                total,
                detailReturBarang: {
                    create: data.details.map((detail) => {
                        const subtotal = new Decimal(detail.hargaBeli).mul(
                            detail.jumlah
                        )

                        return {
                            barangId: detail.barangId,
                            jumlah: detail.jumlah,
                            hargaBeli: new Decimal(detail.hargaBeli),
                            subtotal
                        }
                    })
                }
            }

            return tx.returBarang.create({
                data: createData,
                include: {
                    detailReturBarang: {
                        include: {
                            barang: {
                                select: { id: true, nama: true, barcode: true }
                            }
                        }
                    },
                    supplier: true,
                    user: { select: { id: true, username: true } }
                }
            })
        })
    }

    async update(id: number, data: UpdateReturBarangDto) {
        return this.prisma.$transaction(
            async (tx) => {
                const retur = await tx.returBarang.findUnique({
                    where: { id },
                    include: { detailReturBarang: true }
                })

                if (!retur) {
                    throw new NotFoundException(
                        `Retur barang dengan id ${id} tidak ditemukan`
                    )
                }

                if (
                    data.supplierId !== undefined &&
                    data.supplierId !== null
                ) {
                    const supplier = await tx.supplier.findUnique({
                        where: { id: data.supplierId },
                        select: { id: true }
                    })

                    if (!supplier) {
                        throw new NotFoundException(
                            `Supplier dengan id ${data.supplierId} tidak ditemukan`
                        )
                    }
                }

                const details: ReturDetailInput[] =
                    data.details ?? retur.detailReturBarang

                await this.restoreStock(tx, retur.detailReturBarang)
                const total = await this.deductStock(tx, details)

                const updateData: Prisma.ReturBarangUncheckedUpdateInput = {
                    total,
                    detailReturBarang: {
                        deleteMany: {},
                        create: details.map((detail) => ({
                            barangId: detail.barangId,
                            jumlah: detail.jumlah,
                            hargaBeli: new Decimal(detail.hargaBeli),
                            subtotal: new Decimal(detail.hargaBeli).mul(
                                detail.jumlah
                            )
                        }))
                    }
                }

                if (data.tanggal !== undefined) {
                    updateData.tanggal = new Date(data.tanggal)
                }
                if (data.supplierId !== undefined) {
                    updateData.supplierId = data.supplierId ?? null
                }
                if (data.noReferensi !== undefined) {
                    updateData.noReferensi = data.noReferensi
                }
                if (data.remark !== undefined) {
                    updateData.remark = data.remark
                }

                return tx.returBarang.update({
                    where: { id },
                    data: updateData,
                    include: {
                        detailReturBarang: {
                            include: {
                                barang: {
                                    select: {
                                        id: true,
                                        nama: true,
                                        barcode: true
                                    }
                                }
                            }
                        },
                        supplier: true,
                        user: { select: { id: true, username: true } }
                    }
                })
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
        )
    }

    async remove(id: number) {
        return this.prisma.$transaction(
            async (tx) => {
                const retur = await tx.returBarang.findUnique({
                    where: { id },
                    include: { detailReturBarang: true }
                })

                if (!retur) {
                    throw new NotFoundException(
                        `Retur barang dengan id ${id} tidak ditemukan`
                    )
                }

                await this.restoreStock(tx, retur.detailReturBarang)
                await tx.detailReturBarang.deleteMany({
                    where: { returBarangId: id }
                })

                return tx.returBarang.delete({ where: { id } })
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
        )
    }

    private async deductStock(
        tx: Prisma.TransactionClient,
        details: ReturDetailInput[]
    ) {
        const quantitiesByBarang = new Map<number, number>()
        let total = new Decimal(0)

        for (const detail of details) {
            const barang = await tx.barang.findUnique({
                where: { id: detail.barangId },
                select: { id: true }
            })

            if (!barang) {
                throw new NotFoundException(
                    `Barang dengan id ${detail.barangId} tidak ditemukan`
                )
            }

            quantitiesByBarang.set(
                detail.barangId,
                (quantitiesByBarang.get(detail.barangId) ?? 0) + detail.jumlah
            )
            total = total.plus(new Decimal(detail.hargaBeli).mul(detail.jumlah))
        }

        for (const [barangId, jumlah] of quantitiesByBarang) {
            const update = await tx.barang.updateMany({
                where: { id: barangId, qty: { gte: jumlah } },
                data: { qty: { decrement: jumlah } }
            })

            if (update.count === 0) {
                throw new BadRequestException(
                    `Stok barang dengan id ${barangId} tidak cukup untuk retur`
                )
            }
        }

        return total
    }

    private async restoreStock(
        tx: Prisma.TransactionClient,
        details: Array<Pick<ReturDetailInput, 'barangId' | 'jumlah'>>
    ) {
        const quantitiesByBarang = new Map<number, number>()

        for (const detail of details) {
            quantitiesByBarang.set(
                detail.barangId,
                (quantitiesByBarang.get(detail.barangId) ?? 0) + detail.jumlah
            )
        }

        for (const [barangId, jumlah] of quantitiesByBarang) {
            await tx.barang.update({
                where: { id: barangId },
                data: { qty: { increment: jumlah } }
            })
        }
    }
}
