import { Test, TestingModule } from '@nestjs/testing';
import { KategoriService } from './kategori.service';
import { PrismaService } from '../prisma/prisma.service';

describe('KategoriService', () => {
  let service: KategoriService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KategoriService,
        {
          provide: PrismaService,
          useValue: {}
        }
      ],
    }).compile();

    service = module.get<KategoriService>(KategoriService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
