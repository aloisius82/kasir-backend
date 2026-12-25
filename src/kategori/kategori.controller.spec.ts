import { Test, TestingModule } from '@nestjs/testing';
import { KategoriController } from './kategori.controller';
import { KategoriService } from './kategori.service';
import { AuthService } from '../auth/auth.service';

describe('KategoriController', () => {
  let controller: KategoriController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [KategoriController],
      providers: [
        {
          provide: AuthService,
          useValue: {}
        },
        {
          provide: KategoriService,
          useValue: {
            findAll: jest.fn(),
            getTree: jest.fn(),
            findOne: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            updateStatus: jest.fn(),
            remove: jest.fn()
          }
        }
      ]
    }).compile();

    controller = module.get<KategoriController>(KategoriController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
