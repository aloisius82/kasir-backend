import { Test, TestingModule } from '@nestjs/testing';
import { SupplierService } from './supplier.service';
import { PrismaService } from '../prisma/prisma.service';

describe('SupplierService', () => {
  let service: SupplierService;
  let prisma: {
    $transaction: jest.Mock;
    supplier: {
      findMany: jest.Mock;
      count: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn((queries) => Promise.all(queries)),
      supplier: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SupplierService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<SupplierService>(SupplierService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('filters suppliers by supplierId from goods receipts', async () => {
    await service.list(undefined, undefined, undefined, 7);

    const where = {
      penerimaan: { some: { supplierId: 7 } },
    };
    expect(prisma.supplier.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where }),
    );
    expect(prisma.supplier.count).toHaveBeenCalledWith({ where });
  });

  it('filters suppliers by barangId from goods receipt details', async () => {
    await service.list(undefined, undefined, undefined, undefined, 12);

    const where = {
      penerimaan: {
        some: {
          detailPenerimaan: { some: { barangId: 12 } },
        },
      },
    };
    expect(prisma.supplier.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where }),
    );
    expect(prisma.supplier.count).toHaveBeenCalledWith({ where });
  });

  it('applies supplierId and barangId to the same goods receipt', async () => {
    await service.list(undefined, undefined, undefined, 7, 12);

    expect(prisma.supplier.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          penerimaan: {
            some: {
              supplierId: 7,
              detailPenerimaan: { some: { barangId: 12 } },
            },
          },
        },
      }),
    );
  });
});
