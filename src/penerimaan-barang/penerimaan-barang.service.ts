import {
    HttpException,
    HttpStatus,
    Injectable,
    NotFoundException
} from '@nestjs/common'
import { Prisma } from '@prisma/client'
import {
    AddPenerimaanBarangDetailDto,
    CreatePenerimaanBarangDetailDto,
    CreatePenerimaanBarangDto,
    UpdatePenerimaanBarangDto
} from './penerimaan-barang.dto'
import { PrismaService } from '../prisma/prisma.service'
import { StatusPenerimaan } from '@prisma/client'
import { Decimal } from '@prisma/client/runtime/library'

// cspell:ignore harga Beli

@Injectable()
export class PenerimaanBarangService {
    constructor(private prisma: PrismaService) {}

    async findAll({ q }: { q?: string }) {
        return this.prisma.penerimaan.findMany({
            where: q
                ? {
                      OR: [
                          { noReferensi: { contains: q } },
                          { pengirim: { contains: q } },
                          { remark: { contains: q } },
                          { supplier: { is: { nama: { contains: q } } } }
                      ]
                  }
                : undefined,
            include: { detailPenerimaan: true, user: true, supplier: true },
            orderBy: { tanggal: 'desc' }
        })
    }

    async findOne(id: number) {
        const penerimaan = await this.prisma.penerimaan.findUnique({
            where: { id },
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

        if (!penerimaan) {
            throw new NotFoundException(
                `Penerimaan barang dengan id ${id} tidak ditemukan`
            )
        }

        return penerimaan
    }

    async update(id: number, data: UpdatePenerimaanBarangDto) {
        const updateData: Prisma.PenerimaanUncheckedUpdateInput = {}

        if (data.tanggal !== undefined) {
            updateData.tanggal = new Date(data.tanggal)
        }
        if (data.noReferensi !== undefined) {
            updateData.noReferensi = data.noReferensi
        }
        if (data.orderId !== undefined) {
            updateData.orderId = data.orderId
        }
        if (data.supplierId !== undefined) {
            updateData.supplierId = data.supplierId
        }
        if (data.pengirim !== undefined) {
            updateData.pengirim = data.pengirim
        }
        if (data.remark !== undefined) {
            updateData.remark = data.remark
        }
        if (data.termin !== undefined) {
            updateData.termin = data.termin
        }
        if (data.metode !== undefined) {
            updateData.metode = data.metode
        }
        if (data.tanggalJatuhTempo !== undefined) {
            updateData.tanggalJatuhTempo = data.tanggalJatuhTempo
                ? new Date(data.tanggalJatuhTempo)
                : null
        }
        if (data.biayaPengiriman !== undefined) {
            updateData.biayaPengiriman = data.biayaPengiriman
        }
        if (data.biayaAdmin !== undefined) {
            updateData.biayaAdmin = data.biayaAdmin
        }
        if (data.biayaLain !== undefined) {
            updateData.biayaLain = data.biayaLain
        }
        if (data.pembayaran !== undefined) {
            updateData.pembayaran = data.pembayaran
        }
        if (data.refTagihan !== undefined) {
            updateData.refTagihan = data.refTagihan
        }
        if (data.refPembayaran !== undefined) {
            updateData.refPembayaran = data.refPembayaran
        }
        if (data.tanggalPembayaran !== undefined) {
            updateData.tanggalPembayaran = data.tanggalPembayaran
                ? new Date(data.tanggalPembayaran)
                : null
        }
        if (data.statusPembayaran !== undefined) {
            updateData.statusPembayaran = data.statusPembayaran
        }
        if (data.remarkPembayaran !== undefined) {
            updateData.remarkPembayaran = data.remarkPembayaran
        }

        return this.prisma.penerimaan.update({
            where: { id },
            data: updateData,
            include: { supplier: true }
        })
    }

    async createDetail(data: AddPenerimaanBarangDetailDto) {
        return this.prisma.$transaction(async (tx) => {
            const penerimaan = await tx.penerimaan.findUnique({
                where: { id: data.penerimaanId },
                select: { id: true }
            })

            if (!penerimaan) {
                throw new NotFoundException(
                    `Penerimaan barang dengan id ${data.penerimaanId} tidak ditemukan`
                )
            }

            const barang = await tx.barang.findUnique({
                where: { id: data.barangId }
            })

            if (!barang) {
                throw new NotFoundException(
                    `Barang dengan id ${data.barangId} tidak ditemukan`
                )
            }

            const subtotal = new Decimal(
                Number(data.jumlah) * Number(data.hargaBeli)
            )
            const hargaBeli = new Decimal(data.hargaBeli)
            const detail = await tx.detailPenerimaan.create({
                data: {
                    penerimaanId: data.penerimaanId,
                    barangId: data.barangId,
                    jumlah: data.jumlah,
                    hargaBeli,
                    subtotal,
                    expired: data.expired ? new Date(data.expired) : null,
                    batch: data.batch ?? null
                }
            })

            const updateBarang: Prisma.BarangUncheckedUpdateInput = {
                qty: barang.qty < 0 ? data.jumlah : barang.qty + data.jumlah,
                hargaBeliTerakhir: hargaBeli,
                hpp: barang.hpp
            }

            if (Number(barang.hpp) > 0 && barang.qty > 0) {
                updateBarang.hpp = new Decimal(
                    (barang.qty * Number(barang.hpp) +
                        Number(hargaBeli) * data.jumlah) /
                        (barang.qty + data.jumlah)
                )
            } else if (barang.qty < 0) {
                updateBarang.hpp = hargaBeli
            }

            await tx.barang.update({
                where: { id: data.barangId },
                data: updateBarang
            })

            await tx.penerimaan.update({
                where: { id: data.penerimaanId },
                data: { total: { increment: subtotal } }
            })

            return detail
        })
    }

    async create(userId: number, data: CreatePenerimaanBarangDto) {
        try {
            console.log('PenerimaanBarangService.create data:', data)

            const qData: { data: Prisma.PenerimaanUncheckedCreateInput } = {
                data: {
                    tanggal: new Date(data.tanggal),
                    userId,
                    noReferensi: data.noReferensi ?? null,
                    orderId: null as number | null,
                    supplierId: data.supplierId ?? null,
                    pengirim: data.pengirim ?? null,
                    remark: data.remark ?? null,
                    termin: data.termin ?? null,
                    metode: data.metode === undefined ? 'cash' : data.metode,
                    tanggalJatuhTempo: data.tanggalJatuhTempo
                        ? new Date(data.tanggalJatuhTempo)
                        : null,
                    biayaPengiriman: data.biayaPengiriman ?? 0,
                    biayaAdmin: data.biayaAdmin ?? 0,
                    biayaLain: data.biayaLain ?? 0,
                    pembayaran: data.pembayaran || null,
                    refTagihan: data.refTagihan ?? null,
                    refPembayaran: data.refPembayaran ?? null,
                    tanggalPembayaran: data.tanggalPembayaran
                        ? new Date(data.tanggalPembayaran)
                        : null,
                    statusPembayaran: data.statusPembayaran ?? null,
                    remarkPembayaran: data.remarkPembayaran ?? null,
                    total: new Decimal(0),
                    status: StatusPenerimaan.open
                }
            }
            const order = await this.prisma.order.findFirst({
                where: {
                    OR: [
                        { id: data.orderId ?? undefined },
                        { noReferensi: data.orderNo?.toString() ?? undefined }
                    ]
                }
            })
            if (data.termin === 'termin 0 hari' && data.metode === 'cash') {
                qData.data.status = StatusPenerimaan.close
            }
            if (order) {
                qData.data.orderId = order.id
            } else if (data.orderNo) {
                qData.data.remark = qData.data.remark
                    ? `${qData.data.remark} (Order No: ${data.orderNo})`
                    : `Order No: ${data.orderNo}`
            }
            const rxRow = await this.prisma.penerimaan.create(qData)

            let total = 0

            if (data.details && data.details.length > 0) {
                for (const detail of data.details) {
                    const barang = await this.prisma.barang.findFirst({
                        where: { id: detail.barangId }
                    })

                    if (!barang) {
                        throw new NotFoundException(
                            `Barang dengan id ${detail.barangId} tidak ditemukan`
                        )
                    }

                    const subtotalValue =
                        Number(detail.jumlah) * Number(detail.hargaBeli)
                    total += subtotalValue

                    const subtotal = new Decimal(subtotalValue)
                    await this.prisma.detailPenerimaan.create({
                        data: {
                            penerimaanId: rxRow.id,
                            barangId: detail.barangId,
                            jumlah: detail.jumlah,
                            subtotal,
                            hargaBeli: detail.hargaBeli,
                            expired: detail.expired
                                ? new Date(detail.expired)
                                : null,
                            batch: detail.batch ?? null
                        }
                    })

                    const newData = {
                        qty:
                            barang.qty < 0
                                ? detail.jumlah
                                : barang.qty + detail.jumlah,
                        hargaBeliTerakhir: detail.hargaBeli,
                        hpp: barang.hpp
                    }

                    if (Number(barang.hpp) > 0 && barang.qty > 0) {
                        newData.hpp = new Decimal(
                            (barang.qty * Number(barang.hpp) +
                                Number(detail.hargaBeli) * detail.jumlah) /
                                (barang.qty + detail.jumlah)
                        )
                    } else if (barang.qty < 0) {
                        newData.hpp = new Decimal(detail.hargaBeli)
                    }

                    await this.prisma.barang.update({
                        where: { id: detail.barangId },
                        data: newData
                    })
                }
            }

            if (total > 0) {
                await this.prisma.penerimaan.update({
                    where: { id: rxRow.id },
                    data: { total: new Decimal(total) }
                })
            }

            return this.prisma.penerimaan.findFirst({
                where: { id: rxRow.id },
                include: { supplier: true }
            })
        } catch (error) {
            console.error('PenerimaanBarangService.create ERROR:', error)
            if (error instanceof HttpException) {
                throw error
            }
            throw new HttpException(
                'Internal Server Error',
                HttpStatus.INTERNAL_SERVER_ERROR
            )
        }
    }
}
