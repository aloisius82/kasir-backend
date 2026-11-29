import { Module } from '@nestjs/common'
import { AuthService } from '../auth/auth.service'
import { PrismaModule } from '../prisma/prisma.module'
import { ReturBarangController } from './retur-barang.controller'
import { ReturBarangService } from './retur-barang.service'

@Module({
    imports: [PrismaModule],
    controllers: [ReturBarangController],
    providers: [AuthService, ReturBarangService]
})
export class ReturBarangModule {}
