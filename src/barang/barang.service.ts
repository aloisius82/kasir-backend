import {
    ForbiddenException,
    BadRequestException,
    Injectable,
    NotFoundException,
    ConflictException,
    InternalServerErrorException,
    HttpException,
    HttpStatus
} from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import {
    CreateBarangDto,
    DetailStockOpnameDto,
    SearchQueryDto,
    StockOpnameDto
} from './barang.dto'
import { StokcOpnameType, StockOpnameStatus } from '@prisma/client'
import { isNumber } from 'util'
import { throws } from 'assert'

@Injectable()
export class BarangService {
    constructor(private prisma: PrismaService) {}

    async create(data: CreateBarangDto) {
        const dataBarang = Object.assign(
            {
                hargaBeliTerakhir: data.hargaBeli,
                hpp: data.hargaBeli,
                saleLokasiId: 1, // Default location
                kategoriId: 1, // Default kategori
                barcode: null
            },
            data
        )
        dataBarang.barcode = dataBarang.barcode?.trim()
        if (dataBarang.barcode === '' || dataBarang.barcode?.length === 0) {
            dataBarang.barcode = null
        }
        return this.prisma.barang.create({
            data: dataBarang,
            include: { kategori: true }
        })
    }

    async findAll({ q }: { q?: string }) {
        const where = {
            inactive: false,
            ...(q
                ? {
                      OR: [
                          {
                              nama: {
                                  contains: q
                                  // mode: 'insensitive'
                              }
                          },
                          {
                              barcode: {
                                  contains: q
                                  // mode: 'insensitive'
                              }
                          }
                      ]
                  }
                : {})
        }
        return this.prisma.barang.findMany({
            where,
            select: { id: true, nama: true, barcode: true, hargaJual: true }
        })
    }

    async search(query: SearchQueryDto) {
        const { key, page, num, supplierId } = query
        const pageNumber = page || 1
        const itemsPerPage = num || 10
        const skip = (pageNumber - 1) * itemsPerPage
        const searchKey = key || ''

        const whereClause = {
            inactive: false,
            ...(supplierId !== undefined
                ? {
                      detailPenerimaan: {
                          some: {
                              penerimaan: { supplierId }
                          }
                      }
                  }
                : {}),
            OR: [
                {
                    nama: {
                        contains: searchKey
                        // mode: 'insensitive'
                    }
                },
                {
                    barcode: {
                        contains: searchKey
                        // mode: 'insensitive'
                    }
                }
            ]
        }

        const [data, total] = await this.prisma.$transaction([
            this.prisma.barang.findMany({
                where: whereClause,
                skip: skip,
                take: Number(itemsPerPage)
            }),
            this.prisma.barang.count({ where: whereClause })
        ])

        const dataWithSaleQty = await Promise.all(
            data.map(async (item) => {
                const saleQty = await this.prisma.detailPenjualan.aggregate({
                    _sum: {
                        jumlah: true
                    },
                    where: {
                        barangId: item.id
                    }
                })
                return {
                    ...item,
                    saleQty: saleQty._sum.jumlah || 0
                }
            })
        )

        return {
            data: dataWithSaleQty,
            total,
            page: pageNumber,
            num: itemsPerPage,
            totalPages: Math.ceil(total / itemsPerPage)
        }
    }

    async findOne(id: number) {
        return this.prisma.barang.findFirst({ where: { id, inactive: false } })
    }

    async stockOpname(userId: number, data: StockOpnameDto) {
        const res = await this.prisma.stockOpname.create({
            data: {
                tanggal: new Date(data.tanggal),
                userId,
                remark: data.remark
            }
        })
        if (data.details && data.details.length > 0) {
            data.details.forEach(async (detail) => {
                const dbBarang = await this.prisma.barang.findUnique({
                    where: { id: detail.barangId }
                })
                // console.log('dbBarang', dbBarang)
                const detailData = {
                    stockOpnameId: res.id,
                    barangId: detail.barangId,
                    countQty: detail.countQty,
                    dbQty: dbBarang?.qty || 0,
                    selisihQty: detail.countQty - (dbBarang?.qty || 0),
                    remark: detail.remark,
                    adjustmentType: StokcOpnameType.qtyAdjustment
                }
                // console.log('-------------------------------', detailData)
                const detailRes = await this.prisma.detailStockOpname.create({
                    data: {
                        stockOpnameId: res.id,
                        barangId: detail.barangId,
                        countQty: detail.countQty,
                        dbQty: dbBarang?.qty || 0,
                        selisih: detail.countQty - (dbBarang?.qty || 0),
                        remark: detail.remark,
                        adjustmentType: detailData.adjustmentType
                    }
                })
                this.prisma.barang
                    .update({
                        where: { id: detail.barangId },
                        data: { qty: detail.countQty }
                    })
                    .then((updateRes) => {
                        console.log('updateRes', updateRes)
                    })
                console.log('detail', detailData)
            })
        }
        return res
    }

    async getListStockOpname(userId?: number) {
        return await this.prisma.stockOpname.findMany({
            where: userId ? { userId } : undefined,
            include: { detailStockOpnames: false },
            orderBy: { createdAt: 'desc' }
        })
    }

    async findOneStockOpname(id: string, userId?: number, role?: string) {
        if (['open', 'deleted', 'close', 'cancel', 'validate'].includes(id)) {
            if (userId) {
                const stockOpname = await this.prisma.stockOpname.findFirst({
                    where: { status: id as StockOpnameStatus, userId: userId },
                    include: { detailStockOpnames: true },
                    orderBy: { createdAt: 'desc' }
                })
                return await this.completeDetailInfo(stockOpname)
            }
            return await this.completeDetailInfo(
                this.prisma.stockOpname.findFirst({
                    where: { status: id as StockOpnameStatus },
                    include: { detailStockOpnames: true },
                    orderBy: { createdAt: 'desc' }
                })
            )
        }
        if (id === 'all') {
            if (role === 'admin') {
                return await this.completeDetailInfo(
                    this.prisma.stockOpname.findMany({
                        include: { detailStockOpnames: false }
                    })
                )
            }
            return await this.completeDetailInfo(
                this.prisma.stockOpname.findMany({
                    include: { detailStockOpnames: false },
                    orderBy: { createdAt: 'desc' },
                    where: { userId: userId }
                })
            )
        }
        if (!isNaN(parseInt(id))) {
            const stockOpname = await this.prisma.stockOpname.findUnique({
                where: { id: parseInt(id) },
                include: { detailStockOpnames: true }
            })
            if (!stockOpname) {
                throw new NotFoundException(
                    `Stock opname with ID ${id} not found`
                )
            }
            return await this.completeDetailInfo(stockOpname)
        }
        throw new BadRequestException(`Invalid stock opname ID: ${id}`)
    }

    async completeDetailInfo(obj: any) {
        if (obj == null) return obj
        if (obj.detailStockOpnames && obj.detailStockOpnames?.length > 0) {
            const ids: number[] = []
            for (const detail of obj.detailStockOpnames) {
                ids.push(detail.barangId)
            }
            const barangs = await this.prisma.barang.findMany({
                where: {
                    id: { in: ids }
                },
                select: { id: true, nama: true, barcode: true }
            })
            const barangById = new Map(barangs.map((item) => [item.id, item]))

            obj.detailStockOpnames = obj.detailStockOpnames.map((detail) => {
                const barang = barangById.get(detail.barangId)
                return {
                    ...detail,
                    namaBarang: barang?.nama || null,
                    barcode: barang?.barcode || null
                }
            })
        }
        return obj
    }

    async stockOpnameClose(id: number, userId: number) {
        const stockOpname = await this.prisma.stockOpname.findUnique({
            where: { id },
            include: { detailStockOpnames: false }
        })
        if (!stockOpname) {
            throw new NotFoundException(`Stock opname with ID ${id} not found`)
        }
        if (stockOpname.status !== 'open') {
            throw new BadRequestException(
                `Stock opname with ID ${id} is not open`
            )
        }
        if (stockOpname.userId !== userId) {
            throw new ForbiddenException(
                `You are not authorized to close this stock opname`
            )
        }

        return this.prisma.stockOpname.update({
            where: { id },
            data: { status: StockOpnameStatus.close }
        })
        // .then((updateRes) => {
        //     console.log('Stock opname closed:', updateRes)
        // })
        // Implementation for closing stock opname
    }

    async stockOpnameAddDetail(userId: number, data: DetailStockOpnameDto) {
        if (
            data.barangId === undefined ||
            data.barangId === null ||
            isNaN(data.barangId) ||
            !isNumber(data.barangId)
        ) {
            throw new NotFoundException(
                `Barang with ID ${data.barangId} not found`
            )
            // throw new BadRequestException(`Barang ID is required`)
            // return null
        }
        try {
            const dbBarang = await this.prisma.barang.findUnique({
                where: { id: data.barangId }
            })
            if (!dbBarang) {
                throw new NotFoundException(
                    `Barang dengan ID ${data.barangId} tidak di temukan`
                )
            }
            const duplicateRow = await this.prisma.detailStockOpname.findMany({
                where: {
                    barangId: data.barangId,
                    stockOpnameId: data.stockOpnameId
                }
            })
            if (duplicateRow.length > 0) {
                throw new ConflictException(
                    `Barang dengan ID ${data.barangId} 1 sudah ditambahkan ke stock opname`
                )
            }
            const detailData = {
                stockOpnameId: data.stockOpnameId,
                barangId: data.barangId,
                countQty: data.countQty,
                dbQty: dbBarang.qty,
                selisih: data.countQty - dbBarang.qty,
                remark: data.remark,
                adjustmentType: StokcOpnameType.qtyAdjustment
            }
            const detailRes = await this.prisma.detailStockOpname.create({
                data: detailData
            })
            await this.prisma.barang.update({
                where: { id: data.barangId },
                data: { qty: data.countQty }
            })
            return detailRes
        } catch (exception) {
            if (exception instanceof HttpException) {
                throw exception
            }
            throw new HttpException(
                'Internal Server Error',
                HttpStatus.INTERNAL_SERVER_ERROR
            )
        }
    }

    async stockOpnameEditDetail(
        userId: number,
        detailId: number,
        data: DetailStockOpnameDto
    ) {
        const detail = await this.prisma.detailStockOpname.findFirstOrThrow({
            where: { id: detailId }
        })
        const dbRes = await this.prisma.detailStockOpname.update({
            where: { id: detailId },
            data: {
                countQty: data.countQty,
                remark: data.remark,
                selisih: detail.dbQty - data.countQty
            }
        })
        await this.prisma.barang.update({
            where: { id: dbRes.barangId },
            data: { qty: dbRes.countQty }
        })
        return dbRes
    }

    async update(id: number, data: any) {
        data.barcode = data.barcode?.trim()
        if (data.barcode === '' || data.barcode?.length === 0) {
            data.barcode = null
        }
        data.updatedAt = new Date()
        return this.prisma.barang.update({ where: { id }, data })
    }

    async remove(id: number) {
        // return this.prisma.barang.delete({ where: { id } })
        return this.prisma.barang.update({
            where: { id },
            data: { inactive: true }
        })
    }
}
