import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException
} from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { CreateKategoriDto, UpdateKategoriDto } from './kategori.dto'

@Injectable()
export class KategoriService {
    constructor(private readonly prisma: PrismaService) {}

    async create(data: CreateKategoriDto) {
        await this.validateParent(data.parentId)
        await this.validateUnique(data.kode, data.nama)

        try {
            return await this.prisma.kategori.create({
                data: {
                    kode: data.kode?.trim() || null,
                    nama: data.nama.trim(),
                    parentId: data.parentId,
                    sortOrder: data.sortOrder ?? 0,
                    isActive: data.isActive ?? true
                },
                include: {
                    parent: true,
                    children: true,
                    _count: { select: { barang: true } }
                }
            })
        } catch (error) {
            this.handlePrismaError(error)
        }
    }

    async findAll() {
        return this.prisma.kategori.findMany({
            orderBy: [{ sortOrder: 'asc' }, { nama: 'asc' }],
            include: {
                parent: true,
                _count: { select: { children: true, barang: true } }
            }
        })
    }

    async getTree() {
        const categories = await this.prisma.kategori.findMany({
            orderBy: [{ sortOrder: 'asc' }, { nama: 'asc' }],
            include: {
                _count: { select: { barang: true } }
            }
        })

        const byId = new Map(categories.map((item) => [item.id, item]))
        const roots: Array<Record<string, any>> = []
        const attached = new Set<number>()

        for (const category of categories) {
            if (category.parentId && byId.has(category.parentId)) {
                continue
            }
            roots.push(this.buildTree(category, byId, attached))
        }

        return roots
    }

    private buildTree(
        category: any,
        byId: Map<number, any>,
        attached: Set<number>
    ): Record<string, any> {
        if (attached.has(category.id)) {
            return { ...category, children: [] }
        }
        attached.add(category.id)
        const children = Array.from(byId.values())
            .filter((item) => item.parentId === category.id)
            .map((item) => this.buildTree(item, byId, attached))

        return { ...category, children }
    }

    async findOne(id: number) {
        const category = await this.prisma.kategori.findUnique({
            where: { id },
            include: {
                parent: true,
                children: true,
                _count: { select: { barang: true } }
            }
        })
        if (!category) {
            throw new NotFoundException(`Kategori dengan ID ${id} tidak ditemukan`)
        }
        return category
    }

    async update(id: number, data: UpdateKategoriDto) {
        await this.findOne(id)
        await this.validateParent(data.parentId, id)

        if (data.kode !== undefined || data.nama !== undefined) {
            await this.validateUnique(data.kode, data.nama, id)
        }

        try {
            return await this.prisma.kategori.update({
                where: { id },
                data: {
                    ...(data.kode !== undefined
                        ? { kode: data.kode.trim() || null }
                        : {}),
                    ...(data.nama !== undefined ? { nama: data.nama.trim() } : {}),
                    ...(data.parentId !== undefined
                        ? { parentId: data.parentId }
                        : {}),
                    ...(data.sortOrder !== undefined
                        ? { sortOrder: data.sortOrder }
                        : {}),
                    ...(data.isActive !== undefined
                        ? { isActive: data.isActive }
                        : {})
                },
                include: {
                    parent: true,
                    children: true,
                    _count: { select: { barang: true } }
                }
            })
        } catch (error) {
            this.handlePrismaError(error)
        }
    }

    async updateStatus(id: number, isActive: boolean) {
        await this.findOne(id)
        return this.prisma.kategori.update({
            where: { id },
            data: { isActive }
        })
    }

    async remove(id: number) {
        await this.findOne(id)
        const [barangCount, barang1Count] = await Promise.all([
            this.prisma.barang.count({ where: { kategoriId: id } }),
            this.prisma.barang_1.count({ where: { kategoriId: id } })
        ])

        if (barangCount > 0 || barang1Count > 0) {
            throw new BadRequestException(
                'Kategori tidak dapat dihapus karena masih digunakan oleh barang'
            )
        }

        try {
            return await this.prisma.kategori.delete({ where: { id } })
        } catch (error) {
            this.handlePrismaError(error)
        }
    }

    private async validateParent(parentId?: number, categoryId?: number) {
        if (parentId === undefined || parentId === null) return
        if (parentId === categoryId) {
            throw new BadRequestException(
                'Kategori tidak boleh dijadikan induk untuk dirinya sendiri'
            )
        }

        const parent = await this.prisma.kategori.findUnique({
            where: { id: parentId },
            select: { id: true }
        })
        if (!parent) {
            throw new NotFoundException(
                `Kategori induk dengan ID ${parentId} tidak ditemukan`
            )
        }

        if (categoryId !== undefined) {
            const descendants = await this.getDescendantIds(categoryId)
            if (descendants.has(parentId)) {
                throw new BadRequestException(
                    'Kategori induk tidak boleh merupakan turunan kategori ini'
                )
            }
        }
    }

    private async getDescendantIds(categoryId: number) {
        const categories = await this.prisma.kategori.findMany({
            select: { id: true, parentId: true }
        })
        const ids = new Set<number>()
        const queue = [categoryId]

        while (queue.length > 0) {
            const currentId = queue.shift() as number
            for (const category of categories) {
                if (category.parentId === currentId && !ids.has(category.id)) {
                    ids.add(category.id)
                    queue.push(category.id)
                }
            }
        }
        return ids
    }

    private async validateUnique(
        kode?: string,
        nama?: string,
        categoryId?: number
    ) {
        if (nama) {
            const existingNama = await this.prisma.kategori.findFirst({
                where: { nama: nama.trim(), ...(categoryId ? { id: { not: categoryId } } : {}) },
                select: { id: true }
            })
            if (existingNama) {
                throw new ConflictException(`Nama kategori "${nama.trim()}" sudah digunakan`)
            }
        }

        if (kode?.trim()) {
            const existingKode = await this.prisma.kategori.findFirst({
                where: { kode: kode.trim(), ...(categoryId ? { id: { not: categoryId } } : {}) },
                select: { id: true }
            })
            if (existingKode) {
                throw new ConflictException(`Kode kategori "${kode.trim()}" sudah digunakan`)
            }
        }
    }

    private handlePrismaError(error: unknown): never {
        if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === 'P2002'
        ) {
            throw new ConflictException('Nama atau kode kategori sudah digunakan')
        }
        throw error
    }
}
