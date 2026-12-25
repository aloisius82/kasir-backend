import {
    Body,
    Controller,
    Get,
    Post,
    Query,
    UseGuards,
    ValidationPipe
} from '@nestjs/common'
import {
    ApiBearerAuth,
    ApiOperation,
    ApiResponse,
    ApiTags
} from '@nestjs/swagger'
import { AuthGuard } from '../auth/auth.guard'
import { RolesGuard } from '../auth/roles.guard'
import { Roles } from '../auth/roles.decorator'
import { Role } from '../user/roles.enum'
import { AiService } from './ai.service'
import {
    KategorisasiBarangDto,
    RestockRecommendationDto,
    SuggestKategoriDto,
    UpdateKategoriBarangDto
} from './dto/ai.dto'

@ApiTags('ai')
@ApiBearerAuth()
@Controller('ai')
@UseGuards(AuthGuard)
export class AiController {
    constructor(private readonly aiService: AiService) {}

    @Get('status')
    @ApiOperation({ summary: 'Cek status konfigurasi integrasi AI' })
    @ApiResponse({
        status: 200,
        description: 'Status konfigurasi AI (model aktif dan apakah API key terpasang).'
    })
    status() {
        return this.aiService.status()
    }

    @Get('restock')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles([Role.admin, Role.owner, Role.kasir])
    @ApiOperation({
        summary: 'Rekomendasi restock barang rendah stok berbasis AI'
    })
    @ApiResponse({
        status: 200,
        description:
            'Daftar barang stok rendah dengan saran jumlah restock, prioritas, dan alasan dari AI.'
    })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    @ApiResponse({ status: 503, description: 'AI belum dikonfigurasi / gagal dihubungi.' })
    restock(
        @Query(new ValidationPipe({ transform: true, whitelist: true }))
        query: RestockRecommendationDto
    ) {
        return this.aiService.recommendRestock(query)
    }

    @Post('suggest-kategori')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles([Role.admin, Role.kasir])
    @ApiOperation({
        summary: 'Sarankan kategori untuk nama/deskripsi barang menggunakan AI'
    })
    @ApiResponse({
        status: 200,
        description:
            'Kategori yang disarankan; jika cocok dengan kategori yang ada, ID kategori dikembalikan.'
    })
    @ApiResponse({ status: 400, description: 'Body tidak valid.' })
    @ApiResponse({ status: 503, description: 'AI belum dikonfigurasi / gagal dihubungi.' })
    suggestKategori(@Body() body: SuggestKategoriDto) {
        return this.aiService.suggestKategori(body)
    }

    @Post('barang-kategori')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles([Role.admin, Role.kasir])
    @ApiOperation({
        summary: 'Sarankan (opsional terapkan) kategori untuk barang tertentu'
    })
    @ApiResponse({
        status: 200,
        description:
            'Saran kategori untuk barang; set terapkan=true untuk langsung memperbarui barang jika kategorinya sudah ada.'
    })
    @ApiResponse({ status: 404, description: 'Barang tidak ditemukan.' })
    @ApiResponse({ status: 503, description: 'AI belum dikonfigurasi / gagal dihubungi.' })
    barangKategori(@Body() body: UpdateKategoriBarangDto) {
        return this.aiService.suggestKategori(body)
    }

    @Post('kategorisasi-barang')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles([Role.admin, Role.kasir])
    @ApiOperation({
        summary:
            'Kategorikan barang menggunakan AI dan buat kategori baru bila perlu'
    })
    @ApiResponse({
        status: 200,
        description:
            'Kategori barang diperbarui. barangId dapat berupa satu ID atau array; tanpa ID semua barang aktif diproses.'
    })
    @ApiResponse({ status: 400, description: 'Body tidak valid.' })
    @ApiResponse({ status: 404, description: 'Barang tidak ditemukan.' })
    @ApiResponse({
        status: 503,
        description: 'AI belum dikonfigurasi / gagal dihubungi.'
    })
    kategorisasiBarang(
        @Body(new ValidationPipe({ transform: true, whitelist: true }))
        body: KategorisasiBarangDto
    ) {
        return this.aiService.kategorisasiBarang(body)
    }
}
