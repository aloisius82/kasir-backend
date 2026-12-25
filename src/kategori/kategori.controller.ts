import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    ParseIntPipe,
    Patch,
    Post,
    UseGuards
} from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import { AuthGuard } from '../auth/auth.guard'
import {
    CreateKategoriDto,
    UpdateKategoriDto,
    UpdateKategoriStatusDto
} from './kategori.dto'
import { KategoriService } from './kategori.service'

@ApiTags('kategori')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('kategori')
export class KategoriController {
    constructor(private readonly kategoriService: KategoriService) {}

    @Get()
    @ApiOperation({ summary: 'Daftar kategori' })
    findAll() {
        return this.kategoriService.findAll()
    }

    @Get('tree')
    @ApiOperation({ summary: 'Struktur pohon kategori' })
    getTree() {
        return this.kategoriService.getTree()
    }

    @Get(':id')
    @ApiOperation({ summary: 'Detail kategori' })
    findOne(@Param('id', ParseIntPipe) id: number) {
        return this.kategoriService.findOne(id)
    }

    @Post()
    @ApiOperation({ summary: 'Tambah kategori' })
    create(@Body() data: CreateKategoriDto) {
        return this.kategoriService.create(data)
    }

    @Patch(':id/status')
    @ApiOperation({ summary: 'Aktif/nonaktif kategori' })
    updateStatus(
        @Param('id', ParseIntPipe) id: number,
        @Body() data: UpdateKategoriStatusDto
    ) {
        return this.kategoriService.updateStatus(id, data.isActive)
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Edit kategori' })
    update(
        @Param('id', ParseIntPipe) id: number,
        @Body() data: UpdateKategoriDto
    ) {
        return this.kategoriService.update(id, data)
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Hapus kategori' })
    remove(@Param('id', ParseIntPipe) id: number) {
        return this.kategoriService.remove(id)
    }
}
