import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { KategoriController } from './kategori.controller';
import { KategoriService } from './kategori.service';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [KategoriController],
  providers: [KategoriService]
})
export class KategoriModule {}
