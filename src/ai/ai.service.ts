import {
    BadGatewayException,
    BadRequestException,
    Injectable,
    Logger,
    NotFoundException
} from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import { AiClient } from './ai.client'
import {
    KategorisasiBarangDto,
    RestockRecommendationDto,
    SuggestKategoriDto
} from './dto/ai.dto'

export interface RestockItem {
    barangId: number
    nama: string
    kategori: string
    stok: number
    terjual: number
    rataRataHarian: number
    saranRestock: number
    prioritas?: string
    alasan?: string
}

export interface RestockResult {
    periodeHari: number
    targetHari: number
    model: string
    ringkasan?: string
    data: RestockItem[]
}

export interface KategoriSuggestion {
    barangId?: number
    namaBarang: string
    kategoriId: number | null
    kategoriNama: string
    kategoriBaru: boolean
    confidence: number
    alasan: string
    diterapkan: boolean
}

const RESTOCK_SYSTEM_PROMPT = `Anda adalah analis stok untuk toko ritel di Indonesia.
Anda menerima data barang yang stoknya rendah beserta rata-rata penjualan harian.
Tugas Anda: tentukan prioritas restock (tinggi, sedang, rendah) dan alasan singkat (maksimal 2 kalimat, bahasa Indonesia) untuk setiap barang.
Jangan mengubah angka yang diberikan. Balas HANYA dengan JSON valid berbentuk:
{"ringkasan":"<=3 kalimat ringkasan kondisi stok","items":[{"barangId":1,"prioritas":"tinggi","alasan":"..."}]}`

const KATEGORI_SYSTEM_PROMPT = `Anda adalah asisten kategorisasi produk untuk toko ritel di Indonesia.
Pilih kategori yang paling tepat untuk barang yang diberikan dari daftar kategori yang sudah ada.
Jika tidak ada yang cocok, usulkan nama kategori baru yang singkat (1-3 kata) dan set kategoriId ke null.
Balas HANYA dengan JSON valid berbentuk:
{"kategoriId":12,"kategoriNama":"Makanan Instan","kategoriBaru":false,"confidence":0.85,"alasan":"...","alternatif":["..."]}`

@Injectable()
export class AiService {
    private readonly logger = new Logger(AiService.name)

    constructor(
        private readonly prisma: PrismaService,
        private readonly ai: AiClient
    ) {}

    status() {
        return {
            configured: this.ai.isConfigured,
            model: this.ai.model
        }
    }

    async recommendRestock(
        query: RestockRecommendationDto
    ): Promise<RestockResult> {
        const periodeHari = query.hari ?? 30
        const targetHari = query.targetHari ?? 30
        const stokMaksimal = query.stokMaksimal ?? 10
        const limit = query.limit ?? 20

        const since = new Date()
        since.setDate(since.getDate() - periodeHari)
        since.setHours(0, 0, 0, 0)

        const barang = await this.prisma.barang.findMany({
            where: {
                inactive: false,
                qty: { lte: stokMaksimal },
                ...(query.kategoriId !== undefined && query.barangId
                    ? {
                          OR: [
                              { kategoriId: query.kategoriId },
                              { id: { in: query.barangId } }
                          ]
                      }
                    : query.kategoriId !== undefined
                      ? { kategoriId: query.kategoriId }
                      : query.barangId
                        ? { id: { in: query.barangId } }
                        : {})
            },
            select: {
                id: true,
                nama: true,
                qty: true,
                kategori: { select: { nama: true } }
            },
            orderBy: { qty: 'asc' },
            take: limit
        })

        if (barang.length === 0) {
            return {
                periodeHari,
                targetHari,
                model: this.ai.model,
                ringkasan:
                    'Tidak ada barang yang memenuhi kriteria stok rendah pada filter yang diberikan.',
                data: []
            }
        }

        const sales = await this.prisma.detailPenjualan.groupBy({
            by: ['barangId'],
            where: {
                barangId: { in: barang.map((item) => item.id) },
                penjualan: { tanggal: { gte: since } }
            },
            _sum: { jumlah: true }
        })
        const salesByBarang = new Map(
            sales.map((row) => [row.barangId, row._sum.jumlah ?? 0])
        )

        const items: RestockItem[] = barang.map((item) => {
            const terjual = salesByBarang.get(item.id) ?? 0
            const rataRataHarian = terjual / periodeHari
            const kebutuhan = Math.ceil(rataRataHarian * targetHari)
            return {
                barangId: item.id,
                nama: item.nama,
                kategori: item.kategori?.nama ?? '-',
                stok: item.qty,
                terjual,
                rataRataHarian: Math.round(rataRataHarian * 100) / 100,
                saranRestock: Math.max(kebutuhan - item.qty, 0)
            }
        })

        let ringkasan: string | undefined
        try {
            const raw = await this.ai.chat(
                [
                    { role: 'system', content: RESTOCK_SYSTEM_PROMPT },
                    {
                        role: 'user',
                        content: JSON.stringify({
                            periodeHari,
                            targetHari,
                            barang: items
                        })
                    }
                ],
                { json: true }
            )
            const parsed = this.parseJson<{
                ringkasan?: string
                items?: {
                    barangId: number
                    prioritas?: string
                    alasan?: string
                }[]
            }>(raw)

            ringkasan = parsed.ringkasan
            const byId = new Map(
                (parsed.items ?? []).map((entry) => [entry.barangId, entry])
            )
            items.forEach((item) => {
                const insight = byId.get(item.barangId)
                if (insight) {
                    item.prioritas = insight.prioritas
                    item.alasan = insight.alasan
                }
            })
        } catch (error) {
            this.logger.warn(
                `Analisa AI untuk restock dilewati: ${
                    error instanceof Error ? error.message : String(error)
                }`
            )
        }

        return {
            periodeHari,
            targetHari,
            model: this.ai.model,
            ringkasan,
            data: items
        }
    }

    async suggestKategori(payload: {
        barangId?: number
        nama?: string
        deskripsi?: string
        terapkan?: boolean
    }): Promise<KategoriSuggestion> {
        let nama = payload.nama
        let deskripsi = payload.deskripsi
        const barangId = payload.barangId

        if (barangId) {
            const barang = await this.prisma.barang.findFirst({
                where: { id: barangId, inactive: false },
                select: { id: true, nama: true, deskripsi: true }
            })
            if (!barang) {
                throw new NotFoundException(
                    `Barang dengan id ${barangId} tidak ditemukan`
                )
            }
            nama = nama || barang.nama
            deskripsi = deskripsi ?? barang.deskripsi ?? undefined
        }

        if (!nama) {
            throw new BadRequestException(
                'nama barang wajib diisi jika barangId tidak dikirim'
            )
        }

        const kategori = await this.prisma.kategori.findMany({
            select: { id: true, nama: true },
            orderBy: { nama: 'asc' }
        })

        const raw = await this.ai.chat(
            [
                { role: 'system', content: KATEGORI_SYSTEM_PROMPT },
                {
                    role: 'user',
                    content: JSON.stringify({
                        barang: { nama, deskripsi },
                        kategoriTersedia: kategori
                    })
                }
            ],
            { json: true, temperature: 0.1 }
        )

        const parsed = this.parseJson<{
            kategoriId?: number | null
            kategoriNama?: string
            kategoriBaru?: boolean
            confidence?: number
            alasan?: string
        }>(raw)

        const matched = parsed.kategoriId
            ? kategori.find((item) => item.id === parsed.kategoriId)
            : undefined

        const nameMatched =
            matched ??
            (parsed.kategoriNama
                ? kategori.find(
                      (item) =>
                          item.nama.toLowerCase() ===
                          parsed.kategoriNama!.toLowerCase()
                  )
                : undefined)

        const kategoriNama = nameMatched?.nama ?? parsed.kategoriNama ?? ''
        if (!kategoriNama) {
            throw new BadGatewayException(
                'AI tidak mengembalikan kategori yang dapat dipakai'
            )
        }

        const suggestion: KategoriSuggestion = {
            barangId,
            namaBarang: nama,
            kategoriId: nameMatched?.id ?? null,
            kategoriNama,
            kategoriBaru: !nameMatched,
            confidence:
                typeof parsed.confidence === 'number' ? parsed.confidence : 0,
            alasan: parsed.alasan ?? '',
            diterapkan: false
        }

        if (payload.terapkan && barangId && nameMatched) {
            await this.prisma.barang.update({
                where: { id: barangId },
                data: { kategoriId: nameMatched.id }
            })
            suggestion.diterapkan = true
        }

        return suggestion
    }

    async kategorisasiBarang(payload: KategorisasiBarangDto) {
        const requestedIds =
            payload.barangId === undefined
                ? undefined
                : Array.isArray(payload.barangId)
                  ? [...new Set(payload.barangId)]
                  : [payload.barangId]

        if (requestedIds?.length === 0) {
            throw new BadRequestException(
                'barangId tidak boleh berupa array kosong'
            )
        }

        const barang = await this.prisma.barang.findMany({
            where: {
                inactive: false,
                ...(requestedIds ? { id: { in: requestedIds } } : {})
            },
            select: { id: true, nama: true },
            orderBy: { id: 'asc' }
        })

        if (requestedIds && barang.length !== requestedIds.length) {
            const foundIds = new Set(barang.map((item) => item.id))
            const missingIds = requestedIds.filter((id) => !foundIds.has(id))
            throw new NotFoundException(
                `Barang dengan id ${missingIds.join(', ')} tidak ditemukan`
            )
        }

        const barangById = new Map(barang.map((item) => [item.id, item]))
        const barangToProcess = requestedIds
            ? requestedIds.map((id) => {
                  const item = barangById.get(id)
                  if (!item) {
                      throw new NotFoundException(
                          `Barang dengan id ${id} tidak ditemukan`
                      )
                  }
                  return item
              })
            : barang
        const data: KategoriSuggestion[] = []

        for (const item of barangToProcess) {
            const suggestion = await this.suggestKategori({
                barangId: item.id,
                terapkan: true
            })

            if (suggestion.kategoriBaru) {
                const namaKategori = suggestion.kategoriNama.trim()
                if (!namaKategori || namaKategori.length > 100) {
                    throw new BadGatewayException(
                        'AI mengembalikan nama kategori kosong atau melebihi 100 karakter'
                    )
                }

                const kategori = await this.prisma.kategori.upsert({
                    where: { nama: namaKategori },
                    create: { nama: namaKategori },
                    update: {}
                })
                await this.prisma.barang.update({
                    where: { id: item.id },
                    data: { kategoriId: kategori.id }
                })
                suggestion.kategoriId = kategori.id
                suggestion.kategoriNama = kategori.nama
                suggestion.diterapkan = true
            }

            data.push(suggestion)
        }

        return { jumlahBarang: data.length, data }
    }

    private parseJson<T>(raw: string): T {
        const cleaned = raw
            .trim()
            .replace(/^```(?:json)?/i, '')
            .replace(/```$/, '')
            .trim()
        try {
            return JSON.parse(cleaned) as T
        } catch {
            const start = cleaned.indexOf('{')
            const end = cleaned.lastIndexOf('}')
            if (start >= 0 && end > start) {
                return JSON.parse(cleaned.slice(start, end + 1)) as T
            }
            throw new BadGatewayException(
                'Respons AI bukan JSON yang valid sehingga tidak dapat diproses'
            )
        }
    }
}
