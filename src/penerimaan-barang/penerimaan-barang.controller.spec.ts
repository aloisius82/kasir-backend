import { PenerimaanBarangController } from './penerimaan-barang.controller'
import { PenerimaanBarangService } from './penerimaan-barang.service'

describe('PenerimaanBarangController', () => {
    let controller: PenerimaanBarangController
    let service: {
        create: jest.Mock
        findAll: jest.Mock
        findOne: jest.Mock
        update: jest.Mock
        createDetail: jest.Mock
    }

    beforeEach(() => {
        service = {
            create: jest.fn().mockResolvedValue({ id: 1 }),
            findAll: jest.fn().mockResolvedValue([]),
            findOne: jest.fn().mockResolvedValue({ id: 1 }),
            update: jest.fn().mockResolvedValue({ id: 1 }),
            createDetail: jest.fn().mockResolvedValue({ id: 99 })
        }

        controller = new PenerimaanBarangController(service as any)
    })

    it('should be defined', () => {
        expect(controller).toBeDefined()
    })

    it('should call service findAll without a required search query', async () => {
        await controller.findAll()

        expect(service.findAll).toHaveBeenCalledWith({ q: undefined })
    })

    it('should pass the optional search query to service findAll', async () => {
        await controller.findAll('barang')

        expect(service.findAll).toHaveBeenCalledWith({ q: 'barang' })
    })

    it('should call service findOne with the receipt id', async () => {
        await controller.findOne(1)

        expect(service.findOne).toHaveBeenCalledWith(1)
    })

    it('should call service create with request user and payload', async () => {
        const payload = {
            tanggal: '2025-01-01',
            remark: 'Barang datang',
            termin: '30 hari',
            tanggalJatuhTempo: '2025-02-01',
            biayaPengiriman: 10000,
            biayaAdmin: 2500,
            biayaLain: 5000,
            refTagihan: 'INV-001',
            refPembayaran: 'PAY-001',
            tanggalPembayaran: '2025-01-15',
            statusPembayaran: 'lunas',
            remarkPembayaran: 'Dibayar melalui transfer',
            metode: 'transfer',
            details: [
                {
                    barangId: 10,
                    jumlah: 2,
                    hargaBeli: 15000,
                    expired: '2025-12-31',
                    batch: 'BATCH-01'
                }
            ]
        }
        const req = { user: { sub: 7 } }

        await controller.create(payload as any, req)

        expect(service.create).toHaveBeenCalledWith(7, payload)
    })

    it('should call service update with the receipt id and partial payload', async () => {
        const payload = { remark: 'Barang diterima lengkap' }

        await controller.update(1, payload)

        expect(service.update).toHaveBeenCalledWith(1, payload)
    })

    it('should pass the detail payload to the service', async () => {
        const payload = {
            penerimaanId: 1,
            barangId: 10,
            jumlah: 2,
            hargaBeli: 15000
        }

        await controller.createDetail(payload)

        expect(service.createDetail).toHaveBeenCalledWith(payload)
    })
})
