import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
    ParseIntPipe,
    Request,
    UseGuards,
    Query,
    ValidationPipe
} from '@nestjs/common'
import {
    ApiTags,
    ApiBearerAuth,
    ApiQuery
} from '@nestjs/swagger'
import {
    AddPenerimaanBarangDetailDto,
    CreatePenerimaanBarangDto,
    CreatePembayaranPenerimaanDto,
    UpdatePenerimaanBarangDto
} from './penerimaan-barang.dto'
import { AuthGuard } from '../auth/auth.guard'
import { PenerimaanBarangService } from './penerimaan-barang.service'

@Controller('penerimaan-barang')
@ApiTags('penerimaan-barang')
export class PenerimaanBarangController {
    constructor(
        private readonly penerimaanBarangService: PenerimaanBarangService
    ) {}

    @Get()
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    @ApiQuery({
        name: 'q',
        required: false,
        type: String,
        description: 'Kata kunci pencarian'
    })
    findAll(@Query('q') q?: string) {
        return this.penerimaanBarangService.findAll({ q })
    }

    @Get(':id')
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    findOne(@Param('id', ParseIntPipe) id: number) {
        return this.penerimaanBarangService.findOne(id)
    }

    @Post()
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    create(@Body() data: CreatePenerimaanBarangDto, @Request() req) {
        return this.penerimaanBarangService.create(req.user.sub, data)
    }

    @Patch(':id')
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    update(
        @Param('id', ParseIntPipe) id: number,
        @Body() data: UpdatePenerimaanBarangDto
    ) {
        return this.penerimaanBarangService.update(id, data)
    }

    @Post('add-detail')
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    createDetail(
        @Body(new ValidationPipe({ transform: true }))
        data: AddPenerimaanBarangDetailDto
    ) {
        return this.penerimaanBarangService.createDetail(data)
    }

    @Post(':id/pembayaran')
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    addPembayaran(
        @Param('id', ParseIntPipe) id: number,
        @Body(new ValidationPipe({ transform: true }))
        data: CreatePembayaranPenerimaanDto,
        @Request() req
    ) {
        return this.penerimaanBarangService.addPembayaran(
            id,
            data,
            req.user.sub
        )
    }

    @Delete(':id/pembayaran/:pembayaranId')
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    removePembayaran(
        @Param('id', ParseIntPipe) id: number,
        @Param('pembayaranId', ParseIntPipe) pembayaranId: number
    ) {
        return this.penerimaanBarangService.removePembayaran(id, pembayaranId)
    }
}
