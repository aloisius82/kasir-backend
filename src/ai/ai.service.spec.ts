import { Test, TestingModule } from '@nestjs/testing'
import { AiService } from './ai.service'
import { AiClient } from './ai.client'
import { PrismaService } from '../prisma/prisma.service'

describe('AiService', () => {
    let service: AiService
    let prisma: {
        barang: { findMany: jest.Mock; findFirst: jest.Mock; update: jest.Mock }
        detailPenjualan: { groupBy: jest.Mock }
        kategori: { findMany: jest.Mock }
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
            kategori: { findMany: jest.fn().mockResolvedValue([]) }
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

    it('throws when barangId is not found', async () => {
        prisma.barang.findFirst.mockResolvedValue(null)

        await expect(
            service.suggestKategori({ barangId: 404 })
        ).rejects.toThrow('tidak ditemukan')
    })
})
