import {
    HttpException,
    HttpStatus,
    Injectable,
    NotFoundException
} from '@nestjs/common'
import { Prisma, StatusPenerimaan } from '@prisma/client'
import { Decimal } from '@prisma/client/runtime/library'
import { PrismaService } from '../prisma/prisma.service'
import {
    AddPenerimaanBarangDetailDto,
    CreatePenerimaanBarangDetailDto,
    CreatePenerimaanBarangDto,
    CreatePembayaranPenerimaanDto,
    UpdatePenerimaanBarangDto
} from './penerimaan-barang.dto'

// cspell:ignore harga

type DbClient = Prisma.TransactionClient | PrismaService

type PenerimaanWithPembayaran = Prisma.PenerimaanGetPayload<{
    include: { pembayaran: true }
}>

const PEMBAYARAN_INCLUDE = {
    pembayaran: { orderBy: { tanggal: 'asc' } }
} satisfies Prisma.PenerimaanInclude

/** Field pembayaran lama yang masih diterima/dikirim demi kompatibilitas API. */
const LEGACY_PAYMENT_FIELDS = [
    'pembayaran',
    'refPembayaran',
    'tanggalPembayaran',
    'statusPembayaran',
    'remarkPembayaran',
    'userIdPembayar',
    'namaPembayar'
] as const

const ASSIGNABLE_FIELDS = [
    'noReferensi',
    'supplierId',
    'pengirim',
    'remark',
    'termin',
    'metode',
    'tanggalJatuhTempo',
    'biayaPengiriman',
    'biayaAdmin',
    'biayaLain',
    'refTagihan'
] as const

@Injectable()
export class PenerimaanBarangService {
    constructor(private prisma: PrismaService) {}

    async findAll({ q }: { q?: string }) {
        const rows = await this.prisma.penerimaan.findMany({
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
            include: {
                detailPenerimaan: true,
                user: { select: { username: true } },
                supplier: true,
                ...PEMBAYARAN_INCLUDE
            },
            orderBy: { tanggal: 'desc' }
        })

        return rows.map((row) => this.withPaymentSummary(row))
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
                user: { select: { username: true } },
                supplier: true,
                ...PEMBAYARAN_INCLUDE
            }
        })

        if (!penerimaan) {
            throw new NotFoundException(
                `Penerimaan barang dengan id ${id} tidak ditemukan`
            )
        }

        return this.withPaymentSummary(penerimaan)
    }

    async update(id: number, data: UpdatePenerimaanBarangDto) {
        return this.prisma.$transaction(async (tx) => {
            await this.ensureExists(tx, id)

            const updateData: Prisma.PenerimaanUncheckedUpdateInput = {}

            if (data.tanggal !== undefined) {
                updateData.tanggal = new Date(data.tanggal)
            }
            for (const field of ASSIGNABLE_FIELDS) {
                if (data[field] !== undefined) {
                    ;(updateData as Record<string, unknown>)[field] =
                        data[field]
                }
            }
            if (data.orderId !== undefined) {
                if (data.orderId !== null) {
                    const order = await tx.order.findUnique({
                        where: { id: data.orderId }
                    })
                    if (!order) {
                        throw new NotFoundException(
                            `Order dengan id ${data.orderId} tidak ditemukan`
                        )
                    }
                }
                updateData.orderId = data.orderId
            }
            if (data.tanggalJatuhTempo !== undefined) {
                updateData.tanggalJatuhTempo = data.tanggalJatuhTempo
                    ? new Date(data.tanggalJatuhTempo)
                    : null
            }

            if (this.hasLegacyPayment(data)) {
                await this.syncLegacyPayment(tx, id, data)
            }

            if (Object.keys(updateData).length > 0) {
                await tx.penerimaan.update({ where: { id }, data: updateData })
            }

            await this.refreshStatus(tx, id)

            return this.findPenerimaan(tx, id)
        })
    }

    async createDetail(data: AddPenerimaanBarangDetailDto) {
        return this.prisma.$transaction(async (tx) => {
            await this.ensureExists(tx, data.penerimaanId)

            const barang = await tx.barang.findUnique({
                where: { id: data.barangId }
            })

            if (!barang) {
                throw new NotFoundException(
                    `Barang dengan id ${data.barangId} tidak ditemukan`
                )
            }

            const hargaBeli = new Decimal(data.hargaBeli)
            const subtotal = new Decimal(
                data.subtotal ?? Number(data.jumlah) * Number(data.hargaBeli)
            )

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

            await this.terapkanStok(tx, barang, data.jumlah, hargaBeli)
            await this.tambahTotal(tx, data.penerimaanId, subtotal)
            await this.refreshStatus(tx, data.penerimaanId)

            return detail
        })
    }

    /** Membuat penerimaan beserta detail, mutasi stok dan pembayaran dalam satu transaksi. */
    async create(userId: number, data: CreatePenerimaanBarangDto) {
        return this.prisma.$transaction(async (tx) => {
            const order = await this.resolveOrder(tx, data)

            const details = data.details ?? []
            const barangs = await this.resolveBarang(tx, details)

            const items = details.map((detail) => {
                const barang = barangs.get(detail.barangId)!
                return {
                    detail,
                    barang,
                    hargaBeli: new Decimal(detail.hargaBeli),
                    subtotal: new Decimal(
                        detail.subtotal ??
                            Number(detail.jumlah) * Number(detail.hargaBeli)
                    )
                }
            })

            const total = items.reduce(
                (acc, item) => acc.add(item.subtotal),
                new Decimal(0)
            )
            const pembayaran = this.normalizePembayaran(data)
            const totalDibayar = pembayaran.reduce(
                (acc, bayar) => acc.add(bayar.jumlah),
                new Decimal(0)
            )

            const header = await tx.penerimaan.create({
                data: {
                    tanggal: new Date(data.tanggal),
                    userId,
                    total,
                    noReferensi: data.noReferensi ?? null,
                    orderId: order?.id ?? null,
                    supplierId: data.supplierId ?? null,
                    pengirim: data.pengirim ?? null,
                    remark: this.resolveRemark(data, order),
                    termin: data.termin ?? null,
                    metode: data.metode === undefined ? 'cash' : data.metode,
                    status: this.resolveInitialStatus(
                        data,
                        total,
                        totalDibayar,
                        pembayaran.length
                    ),
                    tanggalJatuhTempo: data.tanggalJatuhTempo
                        ? new Date(data.tanggalJatuhTempo)
                        : null,
                    biayaPengiriman: data.biayaPengiriman ?? 0,
                    biayaAdmin: data.biayaAdmin ?? 0,
                    biayaLain: data.biayaLain ?? 0,
                    refTagihan: data.refTagihan ?? null
                }
            })

            if (items.length > 0) {
                await tx.detailPenerimaan.createMany({
                    data: items.map(({ detail, subtotal, hargaBeli }) => ({
                        penerimaanId: header.id,
                        barangId: detail.barangId,
                        jumlah: detail.jumlah,
                        hargaBeli,
                        subtotal,
                        expired: detail.expired
                            ? new Date(detail.expired)
                            : null,
                        batch: detail.batch ?? null
                    }))
                })

                for (const { barang, detail, hargaBeli } of items) {
                    await this.terapkanStok(
                        tx,
                        barang,
                        detail.jumlah,
                        hargaBeli
                    )
                }
            }

            if (pembayaran.length > 0) {
                await tx.pembayaranPenerimaan.createMany({
                    data: pembayaran.map((bayar) => ({
                        penerimaanId: header.id,
                        jumlah: bayar.jumlah,
                        tanggal: bayar.tanggal ?? new Date(data.tanggal),
                        metode: bayar.metode ?? data.metode ?? 'cash',
                        refPembayaran: bayar.refPembayaran ?? null,
                        remark: bayar.remark ?? null,
                        userId: bayar.userId ?? userId,
                        namaPembayar: bayar.namaPembayar ?? null
                    }))
                })
                await this.refreshStatus(tx, header.id)
            }

            return this.findPenerimaan(tx, header.id)
        })
    }

    async addPembayaran(
        penerimaanId: number,
        data: CreatePembayaranPenerimaanDto,
        userId: number
    ) {
        return this.prisma.$transaction(async (tx) => {
            await this.ensureExists(tx, penerimaanId)

            await tx.pembayaranPenerimaan.create({
                data: {
                    penerimaanId,
                    jumlah: new Decimal(data.jumlah),
                    tanggal: data.tanggal ? new Date(data.tanggal) : new Date(),
                    metode: data.metode ?? 'cash',
                    refPembayaran: data.refPembayaran ?? null,
                    remark: data.remark ?? null,
                    userId: data.userId ?? userId,
                    namaPembayar: data.namaPembayar ?? null
                }
            })

            await this.refreshStatus(tx, penerimaanId)

            return this.findPenerimaan(tx, penerimaanId)
        })
    }

    async removePembayaran(penerimaanId: number, pembayaranId: number) {
        return this.prisma.$transaction(async (tx) => {
            await this.ensureExists(tx, penerimaanId)

            const pembayaran = await tx.pembayaranPenerimaan.findUnique({
                where: { id: pembayaranId }
            })

            if (!pembayaran || pembayaran.penerimaanId !== penerimaanId) {
                throw new NotFoundException(
                    `Pembayaran dengan id ${pembayaranId} tidak ditemukan pada penerimaan ini`
                )
            }

            await tx.pembayaranPenerimaan.delete({
                where: { id: pembayaranId }
            })
            await this.refreshStatus(tx, penerimaanId)

            return this.findPenerimaan(tx, penerimaanId)
        })
    }

    private async ensureExists(tx: DbClient, id: number) {
        const penerimaan = await tx.penerimaan.findUnique({
            where: { id },
            select: { id: true, status: true, total: true }
        })

        if (!penerimaan) {
            throw new NotFoundException(
                `Penerimaan barang dengan id ${id} tidak ditemukan`
            )
        }

        return penerimaan
    }

    private async findPenerimaan(tx: DbClient, id: number) {
        const row = await tx.penerimaan.findUniqueOrThrow({
            where: { id },
            include: {
                user: { select: { username: true } },
                supplier: true,
                ...PEMBAYARAN_INCLUDE
            }
        })

        return this.withPaymentSummary(row)
    }

    private async resolveOrder(
        tx: DbClient,
        data: CreatePenerimaanBarangDto
    ): Promise<{ id: number } | null> {
        if (!data.orderId && !data.orderNo) {
            return null
        }

        return tx.order.findFirst({
            where: data.orderId
                ? { id: data.orderId }
                : { noReferensi: data.orderNo }
        })
    }

    private async resolveBarang(
        tx: DbClient,
        details: CreatePenerimaanBarangDetailDto[]
    ) {
        const map = new Map<number, { id: number; qty: number; hpp: Decimal }>()

        if (details.length === 0) {
            return map
        }

        const ids = Array.from(new Set(details.map((item) => item.barangId)))
        const found = await tx.barang.findMany({ where: { id: { in: ids } } })

        for (const barang of found) {
            map.set(barang.id, barang)
        }

        for (const id of ids) {
            if (!map.has(id)) {
                throw new NotFoundException(
                    `Barang dengan id ${id} tidak ditemukan`
                )
            }
        }

        return map
    }

    private normalizePembayaran(data: CreatePenerimaanBarangDto) {
        const list: CreatePembayaranPenerimaanDto[] = []

        if (Array.isArray(data.pembayaranList)) {
            list.push(
                ...data.pembayaranList.filter(
                    (bayar) =>
                        bayar?.jumlah !== undefined && Number(bayar.jumlah) > 0
                )
            )
        }

        if (
            list.length === 0 &&
            data.pembayaran !== undefined &&
            data.pembayaran !== null &&
            Number(data.pembayaran) > 0
        ) {
            list.push({
                jumlah: data.pembayaran,
                tanggal: data.tanggalPembayaran ?? undefined,
                metode: data.metode ?? undefined,
                refPembayaran: data.refPembayaran ?? undefined,
                remark: data.remarkPembayaran ?? undefined,
                userId: data.userIdPembayar ?? undefined,
                namaPembayar: data.namaPembayar ?? undefined
            })
        }

        return list.map((bayar) => ({
            jumlah: new Decimal(bayar.jumlah),
            tanggal: bayar.tanggal ? new Date(bayar.tanggal) : undefined,
            metode: bayar.metode,
            refPembayaran: bayar.refPembayaran,
            remark: bayar.remark,
            userId: bayar.userId,
            namaPembayar: bayar.namaPembayar
        }))
    }

    private resolveInitialStatus(
        data: CreatePenerimaanBarangDto,
        total: Decimal,
        totalDibayar: Decimal,
        jumlahPembayaran: number
    ): StatusPenerimaan {
        if (jumlahPembayaran > 0 && total.gt(0) && totalDibayar.gte(total)) {
            return StatusPenerimaan.lunas
        }

        if (
            this.isTerminNol(data.termin) &&
            (data.metode === 'cash' ||
                (data.refPembayaran && jumlahPembayaran > 0))
        ) {
            return StatusPenerimaan.close
        }

        return StatusPenerimaan.open
    }

    /** Memeriksa apakah termin bernilai nol (COD / bayar tunai di tempat). */
    private isTerminNol(termin: string | number | null | undefined): boolean {
        if (termin === null || termin === undefined || termin === '') {
            return false
        }

        const match = String(termin).match(/\d+/)

        return match !== null && Number(match[0]) === 0
    }

    private resolveRemark(
        data: CreatePenerimaanBarangDto,
        order: { id: number } | null
    ) {
        if (data.orderNo && !order) {
            return data.remark
                ? `${data.remark} (Order No: ${data.orderNo})`
                : `Order No: ${data.orderNo}`
        }

        return data.remark ?? null
    }

    private hasLegacyPayment(data: UpdatePenerimaanBarangDto) {
        return LEGACY_PAYMENT_FIELDS.some((field) => data[field] !== undefined)
    }

    /** Menyelaraskan pembayaran flat (cara lama) dengan tabel pembayaran. */
    private async syncLegacyPayment(
        tx: Prisma.TransactionClient,
        penerimaanId: number,
        data: UpdatePenerimaanBarangDto
    ) {
        const existing = await tx.pembayaranPenerimaan.findMany({
            where: { penerimaanId },
            orderBy: { tanggal: 'asc' }
        })

        if (existing.length > 1) {
            throw new HttpException(
                'Penerimaan memiliki lebih dari satu pembayaran. Gunakan endpoint pembayaran.',
                HttpStatus.CONFLICT
            )
        }

        const current = existing[0]
        const jumlah = data.pembayaran

        if (jumlah !== undefined && (jumlah === null || Number(jumlah) <= 0)) {
            if (current) {
                await tx.pembayaranPenerimaan.delete({
                    where: { id: current.id }
                })
            }
            return
        }

        const tanggal =
            data.tanggalPembayaran === undefined
                ? undefined
                : data.tanggalPembayaran
                  ? new Date(data.tanggalPembayaran)
                  : null

        if (current) {
            await tx.pembayaranPenerimaan.update({
                where: { id: current.id },
                data: {
                    jumlah:
                        jumlah === undefined ? undefined : new Decimal(jumlah),
                    tanggal: tanggal ?? undefined,
                    metode: data.metode,
                    refPembayaran: data.refPembayaran,
                    remark: data.remarkPembayaran,
                    userId: data.userIdPembayar,
                    namaPembayar: data.namaPembayar
                }
            })
            return
        }

        if (jumlah === undefined || jumlah === null) {
            return
        }

        await tx.pembayaranPenerimaan.create({
            data: {
                penerimaanId,
                jumlah: new Decimal(jumlah),
                tanggal: tanggal ?? new Date(),
                metode: data.metode ?? 'cash',
                refPembayaran: data.refPembayaran ?? null,
                remark: data.remarkPembayaran ?? null,
                userId: data.userIdPembayar ?? null,
                namaPembayar: data.namaPembayar ?? null
            }
        })
    }

    /** Menyelaraskan status header dengan total pembayaran yang tercatat. */
    private async refreshStatus(tx: Prisma.TransactionClient, id: number) {
        const penerimaan = await tx.penerimaan.findUnique({
            where: { id },
            select: { id: true, status: true, total: true }
        })

        if (!penerimaan || penerimaan.status === StatusPenerimaan.cancel) {
            return
        }

        const total = new Decimal(penerimaan.total)
        const totalDibayar = await this.sumPembayaran(tx, id)

        if (total.gt(0) && totalDibayar.gte(total)) {
            if (penerimaan.status !== StatusPenerimaan.lunas) {
                await tx.penerimaan.update({
                    where: { id },
                    data: { status: StatusPenerimaan.lunas }
                })
            }
            return
        }

        if (penerimaan.status === StatusPenerimaan.lunas) {
            await tx.penerimaan.update({
                where: { id },
                data: { status: StatusPenerimaan.open }
            })
        }
    }

    private async tambahTotal(
        tx: Prisma.TransactionClient,
        id: number,
        subtotal: Decimal
    ) {
        await tx.penerimaan.update({
            where: { id },
            data: { total: { increment: subtotal } }
        })
    }

    private async sumPembayaran(tx: DbClient, penerimaanId: number) {
        const aggregate = await tx.pembayaranPenerimaan.aggregate({
            where: { penerimaanId },
            _sum: { jumlah: true }
        })

        return new Decimal(aggregate._sum.jumlah ?? 0)
    }

    /** Menambah stok barang dan menghitung ulang HPP rata-rata bergerak. */
    private async terapkanStok(
        tx: Prisma.TransactionClient,
        barang: { id: number; qty: number; hpp: Decimal },
        jumlah: number,
        hargaBeli: Decimal
    ) {
        const qtyLama = barang.qty
        const hppLama = new Decimal(barang.hpp ?? 0)

        let hpp = hppLama

        if (qtyLama < 0) {
            hpp = hargaBeli
        } else if (hppLama.gt(0) && qtyLama > 0) {
            hpp = new Decimal(qtyLama)
                .mul(hppLama)
                .add(new Decimal(jumlah).mul(hargaBeli))
                .div(qtyLama + jumlah)
        }

        await tx.barang.update({
            where: { id: barang.id },
            data: {
                qty: qtyLama < 0 ? jumlah : qtyLama + jumlah,
                hargaBeliTerakhir: hargaBeli,
                hpp
            }
        })
    }

    /**
     * Menambahkan ringkasan pembayaran pada header. Field `pembayaran`,
     * `refPembayaran`, dan kawan-kawan tetap dikirim agar klien lama tidak rusak.
     */
    private withPaymentSummary<T extends PenerimaanWithPembayaran>(row: T) {
        const pembayaran = row.pembayaran ?? []
        const total = new Decimal(row.total)
        const totalDibayar = pembayaran.reduce(
            (acc, bayar) => acc.add(new Decimal(bayar.jumlah)),
            new Decimal(0)
        )
        const sisaTagihan = total.minus(totalDibayar)
        const latest = pembayaran[pembayaran.length - 1]

        return {
            ...row,
            pembayaran: totalDibayar,
            totalDibayar,
            sisaTagihan: sisaTagihan.lt(0) ? new Decimal(0) : sisaTagihan,
            statusPembayaran: this.deriveStatusPembayaran(total, totalDibayar),
            pembayaranList: pembayaran,
            refPembayaran: latest?.refPembayaran ?? null,
            tanggalPembayaran: latest?.tanggal ?? null,
            remarkPembayaran: latest?.remark ?? null,
            namaPembayar: latest?.namaPembayar ?? null
        }
    }

    private deriveStatusPembayaran(
        total: Decimal,
        totalDibayar: Decimal
    ): 'Lunas' | 'Terhutang' | 'Partial' | null {
        if (totalDibayar.lte(0)) {
            return total.lte(0) ? null : 'Terhutang'
        }

        return totalDibayar.gte(total) ? 'Lunas' : 'Partial'
    }
}
