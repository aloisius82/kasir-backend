import { Test, TestingModule } from '@nestjs/testing';
import { BarangService } from './barang.service';
import { PrismaService } from '../prisma/prisma.service';

describe('BarangService', () => {
  let service: BarangService;
  const prismaMock = {
    $transaction: jest.fn(),
    barang: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
    detailPenjualan: {
      aggregate: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BarangService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<BarangService>(BarangService);
    prismaMock.$transaction.mockImplementation((queries) =>
      Promise.all(queries),
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('filters search results by supplier on goods receipts', async () => {
    prismaMock.barang.findMany.mockResolvedValue([{ id: 1 }]);
    prismaMock.barang.count.mockResolvedValue(1);
    prismaMock.detailPenjualan.aggregate.mockResolvedValue({
      _sum: { jumlah: 2 },
    });

    await service.search({ key: 'rice', supplierId: 5 });

    const expectedWhere = expect.objectContaining({
      inactive: false,
      detailPenerimaan: {
        some: { penerimaan: { supplierId: 5 } },
      },
    });
    expect(prismaMock.barang.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expectedWhere }),
    );
    expect(prismaMock.barang.count).toHaveBeenCalledWith({
      where: expectedWhere,
    });
  });
});
