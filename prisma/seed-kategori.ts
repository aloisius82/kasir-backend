import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

type CategorySeed = {
    kode: string
    nama: string
    parent?: string
    sortOrder?: number
}

const categories: CategorySeed[] = [
    // ROOT
    { kode: 'FAR', nama: 'Farmasi' },
    { kode: 'MIN', nama: 'Minimarket' },

    // FARMASI
    { kode: 'FAR-OBT', nama: 'Obat-obatan', parent: 'FAR' },
    { kode: 'FAR-OBT-BBS', nama: 'Obat Bebas', parent: 'FAR-OBT' },
    { kode: 'FAR-OBT-ALG', nama: 'Analgesik', parent: 'FAR-OBT-BBS' },
    { kode: 'FAR-OBT-FLU', nama: 'Obat Flu dan Batuk', parent: 'FAR-OBT-BBS' },
    { kode: 'FAR-OBT-CRN', nama: 'Obat Pencernaan', parent: 'FAR-OBT-BBS' },
    { kode: 'FAR-OBT-DMM', nama: 'Obat Demam', parent: 'FAR-OBT-BBS' },

    { kode: 'FAR-OBT-BBT', nama: 'Obat Bebas Terbatas', parent: 'FAR-OBT' },
    { kode: 'FAR-OBT-KRS', nama: 'Obat Keras', parent: 'FAR-OBT' },
    { kode: 'FAR-OBT-ANT', nama: 'Antibiotik', parent: 'FAR-OBT-KRS' },
    { kode: 'FAR-OBT-HTN', nama: 'Antihipertensi', parent: 'FAR-OBT-KRS' },
    { kode: 'FAR-OBT-DIA', nama: 'Antidiabetes', parent: 'FAR-OBT-KRS' },
    { kode: 'FAR-OBT-JTG', nama: 'Obat Jantung', parent: 'FAR-OBT-KRS' },
    { kode: 'FAR-OBT-KHS', nama: 'Obat Khusus', parent: 'FAR-OBT' },
    { kode: 'FAR-OBT-GEN', nama: 'Obat Generik', parent: 'FAR-OBT' },
    { kode: 'FAR-OBT-PAT', nama: 'Obat Paten', parent: 'FAR-OBT' },

    { kode: 'FAR-TRD', nama: 'Obat Tradisional', parent: 'FAR' },
    { kode: 'FAR-TRD-JAM', nama: 'Jamu', parent: 'FAR-TRD' },
    { kode: 'FAR-TRD-HER', nama: 'Herbal', parent: 'FAR-TRD' },
    { kode: 'FAR-TRD-FIT', nama: 'Fitofarmaka', parent: 'FAR-TRD' },

    { kode: 'FAR-LUR', nama: 'Obat Luar', parent: 'FAR' },
    { kode: 'FAR-LUR-SLP', nama: 'Salep', parent: 'FAR-LUR' },
    { kode: 'FAR-LUR-CRM', nama: 'Krim', parent: 'FAR-LUR' },
    { kode: 'FAR-LUR-MTA', nama: 'Tetes Mata', parent: 'FAR-LUR' },
    { kode: 'FAR-LUR-TLG', nama: 'Tetes Telinga', parent: 'FAR-LUR' },

    { kode: 'FAR-VIT', nama: 'Vitamin dan Suplemen', parent: 'FAR' },
    { kode: 'FAR-VIT-TGL', nama: 'Vitamin Tunggal', parent: 'FAR-VIT' },
    { kode: 'FAR-VIT-MUL', nama: 'Multivitamin', parent: 'FAR-VIT' },
    { kode: 'FAR-VIT-MIN', nama: 'Mineral', parent: 'FAR-VIT' },
    { kode: 'FAR-VIT-SUP', nama: 'Suplemen Kesehatan', parent: 'FAR-VIT' },

    { kode: 'FAR-ALK', nama: 'Alat Kesehatan', parent: 'FAR' },
    { kode: 'FAR-ALK-DIA', nama: 'Alat Diagnostik', parent: 'FAR-ALK' },
    { kode: 'FAR-ALK-LUK', nama: 'Perawatan Luka', parent: 'FAR-ALK' },
    { kode: 'FAR-ALK-APD', nama: 'Masker dan APD', parent: 'FAR-ALK' },
    { kode: 'FAR-ALK-MED', nama: 'Alat Medis', parent: 'FAR-ALK' },

    // MINIMARKET
    { kode: 'MIN-MKN', nama: 'Makanan', parent: 'MIN' },
    { kode: 'MIN-MKN-RNG', nama: 'Makanan Ringan', parent: 'MIN-MKN' },
    { kode: 'MIN-MKN-KRP', nama: 'Keripik', parent: 'MIN-MKN-RNG' },
    { kode: 'MIN-MKN-BSK', nama: 'Biskuit', parent: 'MIN-MKN-RNG' },
    { kode: 'MIN-MKN-WFR', nama: 'Wafer', parent: 'MIN-MKN-RNG' },
    { kode: 'MIN-MKN-PMN', nama: 'Permen dan Cokelat', parent: 'MIN-MKN-RNG' },
    { kode: 'MIN-MKN-INS', nama: 'Makanan Instan', parent: 'MIN-MKN' },
    { kode: 'MIN-MKN-ROT', nama: 'Roti dan Kue', parent: 'MIN-MKN' },
    { kode: 'MIN-MKN-KMS', nama: 'Makanan Kemasan', parent: 'MIN-MKN' },

    { kode: 'MIN-MNM', nama: 'Minuman', parent: 'MIN' },
    { kode: 'MIN-MNM-AIR', nama: 'Air Mineral', parent: 'MIN-MNM' },
    { kode: 'MIN-MNM-RNG', nama: 'Minuman Ringan', parent: 'MIN-MNM' },
    { kode: 'MIN-MNM-SUS', nama: 'Susu', parent: 'MIN-MNM' },
    { kode: 'MIN-MNM-KOP', nama: 'Kopi dan Teh', parent: 'MIN-MNM' },
    { kode: 'MIN-MNM-ENG', nama: 'Minuman Energi', parent: 'MIN-MNM' },

    { kode: 'MIN-PRD', nama: 'Perawatan Diri', parent: 'MIN' },
    { kode: 'MIN-PRD-WAJ', nama: 'Perawatan Wajah', parent: 'MIN-PRD' },
    { kode: 'MIN-PRD-TUB', nama: 'Perawatan Tubuh', parent: 'MIN-PRD' },
    { kode: 'MIN-PRD-RMB', nama: 'Perawatan Rambut', parent: 'MIN-PRD' },
    {
        kode: 'MIN-PRD-GIG',
        nama: 'Perawatan Gigi dan Mulut',
        parent: 'MIN-PRD'
    },
    { kode: 'MIN-PRD-KOS', nama: 'Kosmetik', parent: 'MIN-PRD' },

    { kode: 'MIN-ANK', nama: 'Ibu dan Anak', parent: 'MIN' },
    { kode: 'MIN-ANK-SUS', nama: 'Susu Formula', parent: 'MIN-ANK' },
    { kode: 'MIN-ANK-POP', nama: 'Popok Bayi', parent: 'MIN-ANK' },
    { kode: 'MIN-ANK-MKN', nama: 'Makanan Bayi', parent: 'MIN-ANK' },
    { kode: 'MIN-ANK-PRL', nama: 'Perlengkapan Bayi', parent: 'MIN-ANK' },

    { kode: 'MIN-RMT', nama: 'Kebutuhan Rumah Tangga', parent: 'MIN' },
    { kode: 'MIN-RMT-DTR', nama: 'Deterjen', parent: 'MIN-RMT' },
    { kode: 'MIN-RMT-PLS', nama: 'Pembersih', parent: 'MIN-RMT' },
    { kode: 'MIN-RMT-TIS', nama: 'Tisu', parent: 'MIN-RMT' },
    { kode: 'MIN-RMT-PRL', nama: 'Perlengkapan Rumah', parent: 'MIN-RMT' },

    { kode: 'MIN-ATK', nama: 'Alat Tulis', parent: 'MIN' },
    { kode: 'MIN-AKS', nama: 'Aksesori', parent: 'MIN' },
    { kode: 'MIN-OTH', nama: 'Produk Lainnya', parent: 'MIN' }
]

async function main() {
    const idByCode = new Map<string, number>()

    for (const item of categories) {
        const parentId = item.parent ? idByCode.get(item.parent) : null

        if (item.parent && !parentId) {
            throw new Error(`Parent tidak ditemukan: ${item.parent}`)
        }

        const category = await prisma.kategori.upsert({
            where: { kode: item.kode },
            update: {
                nama: item.nama,
                parentId,
                sortOrder: item.sortOrder ?? 0,
                isActive: true
            },
            create: {
                kode: item.kode,
                nama: item.nama,
                parentId,
                sortOrder: item.sortOrder ?? 0,
                isActive: true
            }
        })

        idByCode.set(item.kode, category.id)
    }

    console.log(`Berhasil memproses ${categories.length} kategori`)
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect())
