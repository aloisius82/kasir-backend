import {
    Controller,
    Get,
    Post,
    Body,
    Put,
    Param,
    Delete,
    ParseIntPipe,
    Request,
    UseGuards,
    HttpException,
    HttpStatus,
    Query
} from '@nestjs/common'
import {
    ApiTags,
    ApiProperty,
    ApiBearerAuth,
    ApiQuery,
    ApiOperation
} from '@nestjs/swagger'
import { BarangService } from './barang.service'
// import { AuthGuard } from '@nestjs/passport'
import { AuthGuard, AuthAdminGuard } from '../auth/auth.guard'
import { RolesGuard } from '../auth/roles.guard'
import { Roles } from '../auth/roles.decorator'
import { Role } from '../user/roles.enum'
import {
    CreateBarangDto,
    UpdateBarangDto,
    SearchQueryDto,
    StockOpnameDto,
    DetailStockOpnameDto
} from './barang.dto'
// import { isNumber } from 'util'

function isNumber(value: unknown): value is number {
    return typeof value === 'number' && !Number.isNaN(value)
}

@Controller('barang')
@ApiTags('barang')
export class BarangController {
    constructor(private readonly barangService: BarangService) {}

    @Post()
    @UseGuards(AuthGuard, RolesGuard)
    @Roles([Role.admin, Role.kasir])
    @ApiBearerAuth()
    create(@Body() data: CreateBarangDto, @Request() req) {
        return this.barangService.create(data)
    }

    @Get()
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    @ApiQuery({
        name: 'q',
        required: false,
        type: String,
        description: 'Kata kunci pencarian'
    })
    findAll(@Request() req, @Query('q') q?: string) {
        return this.barangService.findAll({ q })
    }

    @Get('list')
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Mencari barang berdasarkan kata kunci dengan paginasi'
    })
    @ApiQuery({
        name: 'key',
        required: false,
        type: String,
        description: 'Kata kunci pencarian (nama atau barcode)'
    })
    @ApiQuery({
        name: 'page',
        required: false,
        type: Number,
        description: 'Nomor halaman'
    })
    @ApiQuery({
        name: 'num',
        required: false,
        type: Number,
        description: 'Jumlah item per halaman'
    })
    list(@Query() query: SearchQueryDto) {
        return this.barangService.search(query)
    }

    @Get('search')
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Mencari barang berdasarkan kata kunci dengan paginasi'
    })
    @ApiQuery({
        name: 'key',
        required: false,
        type: String,
        description: 'Kata kunci pencarian (nama atau barcode)'
    })
    @ApiQuery({
        name: 'page',
        required: false,
        type: Number,
        description: 'Nomor halaman'
    })
    @ApiQuery({
        name: 'num',
        required: false,
        type: Number,
        description: 'Jumlah item per halaman'
    })
    @ApiQuery({
        name: 'supplierId',
        required: false,
        type: Number,
        description: 'Filter berdasarkan supplier dari penerimaan barang'
    })
    search(@Query() query: SearchQueryDto) {
        return this.barangService.search(query)
    }

    @Get('stock-opname')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles([Role.admin, Role.kasir])
    @ApiBearerAuth()
    getListStockOpname(@Request() req) {
        return this.barangService.getListStockOpname(req.user.sub)
    }

    @Get(':id')
    @UseGuards(AuthGuard)
    @ApiBearerAuth()
    findOne(@Param('id', ParseIntPipe) id: number, @Request() req) {
        return this.barangService.findOne(id)
    }

    @Post('stock-opname')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles([Role.admin, Role.kasir])
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Melakukan stock opname untuk barang' })
    async stockOpname(@Body() data: StockOpnameDto, @Request() req) {
        console.log('Stock Opname Request Data:', data)
        console.log('Request User:', req.user) // Log the user information from the request
        if (!req.user || !req.user.sub) {
            throw new HttpException(
                'User not found in request',
                HttpStatus.UNAUTHORIZED
            )
        }
        try {
            return await this.barangService.stockOpname(req.user.sub, data)
        } catch (error) {
            throw new HttpException(error.message, HttpStatus.BAD_REQUEST)
        }
    }

    @Get('stock-opname/:id')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles([Role.admin, Role.kasir])
    @ApiBearerAuth()
    findOneStockOpname(@Param('id') id: string, @Request() req) {
        if (id === 'all') {
            return this.barangService.getListStockOpname(req.user.sub)
        }
        return this.barangService.findOneStockOpname(id, req.user.sub)
    }

    @Post('stock-opname-add-detail')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles([Role.admin, Role.kasir])
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Menambahkan detail stock opname' })
    async stockOpnameAddDetail(
        @Body() data: DetailStockOpnameDto,
        @Request() req
    ) {
        if (
            data.barangId === undefined ||
            data.barangId === null ||
            isNaN(data.barangId) ||
            !isNumber(data.barangId)
        ) {
            throw new HttpException(
                `Barang ID is required and must be a valid number`,
                HttpStatus.BAD_REQUEST
            )
        }
        return this.barangService.stockOpnameAddDetail(req.user.sub, data)
        // try {
        //     return this.barangService.stockOpnameAddDetail(req.user.sub, data)
        // } catch (error) {
        //     throw error
        // }
    }

    @Put('stock-opname-edit-detail/:id')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles([Role.admin, Role.kasir])
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Menambahkan detail stock opname' })
    async stockOpnameEditDetail(
        @Param('id', ParseIntPipe) id: number,
        @Body() data: DetailStockOpnameDto,
        @Request() req
    ) {
        if (
            data.barangId === undefined ||
            data.barangId === null ||
            isNaN(data.barangId) ||
            !isNumber(data.barangId)
        ) {
            throw new HttpException(
                `Barang ID is required and must be a valid number`,
                HttpStatus.BAD_REQUEST
            )
        }
        return this.barangService.stockOpnameEditDetail(req.user.sub, id, data)
    }

    @Put('stock-opname-close/:id')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles([Role.admin, Role.kasir])
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Menutup stock opname' })
    async closeStockOpname(
        @Param('id', ParseIntPipe) id: number,
        @Request() req
    ) {
        // Implementation for closing stock opname
        return this.barangService.stockOpnameClose(id, req.user.sub)
    }

    @Put(':id')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles([Role.admin, Role.kasir])
    @ApiBearerAuth()
    update(
        @Param('id', ParseIntPipe) id: number,
        @Body() data: UpdateBarangDto,
        @Request() req
    ) {
        // console.log('update barang', id, data)
        return this.barangService.update(id, data)
    }

    @Delete(':id')
    @UseGuards(AuthGuard, RolesGuard)
    @Roles([Role.admin, Role.kasir])
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Menghapus barang berdasarkan ID' })
    remove(@Param('id', ParseIntPipe) id: number, @Request() req) {
        return this.barangService.remove(id)
    }
}
