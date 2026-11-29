import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    ParseIntPipe,
    Patch,
    Post,
    Query,
    Request,
    ValidationPipe,
    UseGuards
} from '@nestjs/common'
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger'
import { AuthGuard } from '../auth/auth.guard'
import { CreateReturBarangDto, UpdateReturBarangDto } from './retur-barang.dto'
import { ReturBarangService } from './retur-barang.service'

@Controller('retur-barang')
@ApiTags('retur-barang')
export class ReturBarangController {
    constructor(private readonly returBarangService: ReturBarangService) {}

    @Get()
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    @ApiQuery({
        name: 'q',
        required: false,
        type: String,
        description: 'Cari berdasarkan referensi, catatan, atau supplier'
    })
    findAll(@Query('q') q?: string) {
        return this.returBarangService.findAll({ q })
    }

    @Get(':id')
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    findOne(@Param('id', ParseIntPipe) id: number) {
        return this.returBarangService.findOne(id)
    }

    @Post()
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    create(
        @Body(new ValidationPipe({ transform: true }))
        data: CreateReturBarangDto,
        @Request() req
    ) {
        return this.returBarangService.create(req.user.sub, data)
    }

    @Patch(':id')
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    update(
        @Param('id', ParseIntPipe) id: number,
        @Body(new ValidationPipe({ transform: true }))
        data: UpdateReturBarangDto
    ) {
        return this.returBarangService.update(id, data)
    }

    @Delete(':id')
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    remove(@Param('id', ParseIntPipe) id: number) {
        return this.returBarangService.remove(id)
    }
}
