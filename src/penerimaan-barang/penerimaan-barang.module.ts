import { Module } from '@nestjs/common'
import { PenerimaanBarangController } from './penerimaan-barang.controller'
import { AuthService } from '../auth/auth.service'
import { PrismaModule } from '../prisma/prisma.module'
import { PenerimaanBarangService } from './penerimaan-barang.service';

@Module({
    imports: [PrismaModule],
    controllers: [PenerimaanBarangController],
    providers: [AuthService, PenerimaanBarangService]
})
export class PenerimaanBarangModule {}
