import { ValidationPipe } from '@nestjs/common'
import { Test, TestingModule } from '@nestjs/testing'
import { AiService } from './ai.service'
import { AiClient } from './ai.client'
import { PrismaService } from '../prisma/prisma.service'
import { RestockRecommendationDto } from './dto/ai.dto'

describe('AiService', () => {
    let service: AiService
    let prisma: {
        barang: { findMany: jest.Mock; findFirst: jest.Mock; update: jest.Mock }
        detailPenjualan: { groupBy: jest.Mock }
        kategori: { findMany: jest.Mock; upsert: jest.Mock }
    }
    let ai: { chat: jest.Mock; model: string; isConfigured: boolean }

    beforeEach(async () => {
        prisma = {
            barang: {
                findMany: jest.fn().mockResolvedValue([]),
                findFirst: jest.fn(),
                update: jest.fn().mockResolvedValue({})
            },
            detailPenjualan: { groupBy: jest.fn().mockResolvedValue([]) },
            kategori: {
                findMany: jest.fn().mockResolvedValue([]),
                upsert: jest
                    .fn()
                    .mockResolvedValue({ id: 8, nama: 'Alat Tulis' })
            }
        }
        ai = {
            chat: jest.fn(),
            model: 'test-model',
            isConfigured: true
        }

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AiService,
                { provide: PrismaService, useValue: prisma },
                { provide: AiClient, useValue: ai }
            ]
        }).compile()

        service = module.get<AiService>(AiService)
    })

    it('returns empty recommendation when no low stock items match', async () => {
        const result = await service.recommendRestock({})

        expect(result.data).toEqual([])
        expect(result.model).toBe('test-model')
        expect(ai.chat).not.toHaveBeenCalled()
    })

    it('matches restock recommendations by category or barangId array', async () => {
        await service.recommendRestock({
            kategoriId: 3,
            barangId: [12, 15]
        })

        expect(prisma.barang.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    inactive: false,
                    qty: { lte: 10 },
                    OR: [{ kategoriId: 3 }, { id: { in: [12, 15] } }]
                }
            })
        )
    })

    it('transforms repeated and comma-separated barangId query values', async () => {
        const pipe = new ValidationPipe({ transform: true, whitelist: true })
        const metadata = {
            type: 'query' as const,
            metatype: RestockRecommendationDto
        }

        const repeated = await pipe.transform(
            { barangId: ['12', '15'] },
            metadata
        )
        const commaSeparated = await pipe.transform(
            { barangId: '12,15' },
            metadata
        )

        expect(repeated.barangId).toEqual([12, 15])
        expect(commaSeparated.barangId).toEqual([12, 15])
    })

    it('computes restock quantity from average daily sales', async () => {
        prisma.barang.findMany.mockResolvedValue([
            { id: 1, nama: 'Indomie', qty: 4, kategori: { nama: 'Makanan' } }
        ])
        prisma.detailPenjualan.groupBy.mockResolvedValue([
            { barangId: 1, _sum: { jumlah: 60 } }
        ])
        ai.chat.mockResolvedValue(
            JSON.stringify({
                ringkasan: 'Stok mie menipis',
                items: [
                    {
                        barangId: 1,
                        prioritas: 'tinggi',
                        alasan: 'Penjualan cepat'
                    }
                ]
            })
        )

        const result = await service.recommendRestock({
            hari: 30,
            targetHari: 30,
            stokMaksimal: 10
        })

        expect(result.ringkasan).toBe('Stok mie menipis')
        expect(result.data).toHaveLength(1)
        expect(result.data[0]).toMatchObject({
            barangId: 1,
            terjual: 60,
            rataRataHarian: 2,
            saranRestock: 56,
            prioritas: 'tinggi',
            alasan: 'Penjualan cepat'
        })
    })

    it('still returns base data when AI analysis fails', async () => {
        prisma.barang.findMany.mockResolvedValue([
            { id: 2, nama: 'Sabun', qty: 1, kategori: null }
        ])
        prisma.detailPenjualan.groupBy.mockResolvedValue([])
        ai.chat.mockRejectedValue(new Error('network down'))

        const result = await service.recommendRestock({})

        expect(result.ringkasan).toBeUndefined()
        expect(result.data[0]).toMatchObject({
            barangId: 2,
            terjual: 0,
            saranRestock: 0
        })
    })

    it('matches suggested category with existing category and applies it', async () => {
        prisma.barang.findFirst.mockResolvedValue({
            id: 5,
            nama: 'Indomie Goreng',
            deskripsi: null
        })
        prisma.kategori.findMany.mockResolvedValue([
            { id: 3, nama: 'Makanan Instan' }
        ])
        ai.chat.mockResolvedValue(
            '```json\n{"kategoriId":3,"kategoriNama":"Makanan Instan","kategoriBaru":false,"confidence":0.9,"alasan":"Mie instan"}\n```'
        )

        const result = await service.suggestKategori({
            barangId: 5,
            terapkan: true
        })

        expect(result).toMatchObject({
            barangId: 5,
            kategoriId: 3,
            kategoriNama: 'Makanan Instan',
            kategoriBaru: false,
            diterapkan: true
        })
        expect(prisma.barang.update).toHaveBeenCalledWith({
            where: { id: 5 },
            data: { kategoriId: 3 }
        })
    })

    it('does not apply category when AI proposes a new one', async () => {
        prisma.barang.findFirst.mockResolvedValue({
            id: 9,
            nama: 'Pulpen',
            deskripsi: null
        })
        prisma.kategori.findMany.mockResolvedValue([
            { id: 3, nama: 'Makanan Instan' }
        ])
        ai.chat.mockResolvedValue(
            JSON.stringify({
                kategoriId: null,
                kategoriNama: 'Alat Tulis',
                kategoriBaru: true,
                confidence: 0.7,
                alasan: 'Pulpen'
            })
        )

        const result = await service.suggestKategori({
            barangId: 9,
            nama: 'Pulpen',
            terapkan: true
        })

        expect(result.kategoriId).toBeNull()
        expect(result.kategoriBaru).toBe(true)
        expect(result.diterapkan).toBe(false)
        expect(prisma.barang.update).not.toHaveBeenCalled()
    })

    it('categorizes selected items and creates new categories proposed by AI', async () => {
        prisma.barang.findMany.mockResolvedValue([
            { id: 5, nama: 'Indomie' },
            { id: 9, nama: 'Pulpen' }
        ])
        prisma.barang.findFirst.mockImplementation(({ where }) =>
            Promise.resolve({
                id: where.id,
                nama: where.id === 9 ? 'Pulpen' : 'Indomie',
                deskripsi: null
            })
        )
        prisma.kategori.findMany.mockResolvedValue([
            { id: 3, nama: 'Makanan Instan' }
        ])
        ai.chat
            .mockResolvedValueOnce(
                JSON.stringify({
                    kategoriId: null,
                    kategoriNama: 'Alat Tulis',
                    kategoriBaru: true,
                    confidence: 0.9,
                    alasan: 'Pulpen'
                })
            )
            .mockResolvedValueOnce(
                JSON.stringify({
                    kategoriId: 3,
                    kategoriNama: 'Makanan Instan',
                    kategoriBaru: false,
                    confidence: 0.9,
                    alasan: 'Mie instan'
                })
            )

        const result = await service.kategorisasiBarang({
            barangId: [9, 5]
        })

        expect(result.jumlahBarang).toBe(2)
        expect(result.data.map((item) => item.barangId)).toEqual([9, 5])
        expect(result.data[0]).toMatchObject({
            kategoriId: 8,
            kategoriNama: 'Alat Tulis',
            kategoriBaru: true,
            diterapkan: true
        })
        expect(prisma.kategori.upsert).toHaveBeenCalledWith({
            where: { nama: 'Alat Tulis' },
            create: { nama: 'Alat Tulis' },
            update: {}
        })
        expect(prisma.barang.update).toHaveBeenCalledWith({
            where: { id: 9 },
            data: { kategoriId: 8 }
        })
        expect(prisma.barang.update).toHaveBeenCalledWith({
            where: { id: 5 },
            data: { kategoriId: 3 }
        })
    })

    it('processes all active items when no barangId is provided', async () => {
        prisma.barang.findMany.mockResolvedValue([{ id: 2, nama: 'Sabun' }])
        prisma.barang.findFirst.mockResolvedValue({
            id: 2,
            nama: 'Sabun',
            deskripsi: null
        })
        prisma.kategori.findMany.mockResolvedValue([
            { id: 4, nama: 'Perawatan Tubuh' }
        ])
        ai.chat.mockResolvedValue(
            JSON.stringify({
                kategoriId: 4,
                kategoriNama: 'Perawatan Tubuh',
                kategoriBaru: false,
                confidence: 0.9,
                alasan: 'Sabun mandi'
            })
        )

        const result = await service.kategorisasiBarang({})

        expect(prisma.barang.findMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: { inactive: false } })
        )
        expect(result.jumlahBarang).toBe(1)
        expect(result.data[0]).toMatchObject({
            barangId: 2,
            kategoriId: 4,
            diterapkan: true
        })
    })

    it('accepts a single barangId', async () => {
        prisma.barang.findMany.mockResolvedValue([{ id: 2, nama: 'Sabun' }])
        prisma.barang.findFirst.mockResolvedValue({
            id: 2,
            nama: 'Sabun',
            deskripsi: null
        })
        prisma.kategori.findMany.mockResolvedValue([
            { id: 4, nama: 'Perawatan Tubuh' }
        ])
        ai.chat.mockResolvedValue(
            JSON.stringify({
                kategoriId: 4,
                kategoriNama: 'Perawatan Tubuh',
                kategoriBaru: false,
                confidence: 0.9,
                alasan: 'Sabun mandi'
            })
        )

        const result = await service.kategorisasiBarang({ barangId: 2 })

        expect(prisma.barang.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { inactive: false, id: { in: [2] } }
            })
        )
        expect(result.jumlahBarang).toBe(1)
        expect(result.data[0].barangId).toBe(2)
    })

    it('throws when barangId is not found', async () => {
        prisma.barang.findFirst.mockResolvedValue(null)

        await expect(
            service.suggestKategori({ barangId: 404 })
        ).rejects.toThrow('tidak ditemukan')
    })
})
