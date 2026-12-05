import { clone, delay, fail, matchesText, newId, nowIso, paginate } from './data/query';
import { tables, update } from './data/store';
export interface Supplier {
    id: string;
    name: string;
    company: string;
    email: string;
    phone: string;
    address: string;
    paymentTerms: string;
    category: string;
    status: 'active' | 'inactive';
    notes?: string;
    totalPurchases: number;
    outstandingAmount: number;
    lastOrderDate?: string;
    createdAt: string;
    updatedAt: string;
}

export interface CreateSupplierData {
    name: string;
    company: string;
    email: string;
    phone?: string;
    address?: string;
    paymentTerms?: string;
    category?: string;
    status?: 'active' | 'inactive';
    notes?: string;
    totalPurchases?: number;
    outstandingAmount?: number;
}

export interface UpdateSupplierData extends Partial<CreateSupplierData> {}

export interface SupplierStats {
    totalSuppliers: number;
    activeSuppliers: number;
    totalPurchases: number;
    outstandingAmount: number;
    categories: string[];
}

export interface SuppliersResponse {
    suppliers: Supplier[];
    total: number;
    page: number;
    totalPages: number;
}

export interface SupplierQuery {
    page?: number;
    limit?: number;
    search?: string;
    status?: 'active' | 'inactive';
    category?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
}

class SupplierService {
    async getAll(query: SupplierQuery = {}): Promise<SuppliersResponse> {
        await delay();
        const sortBy = (query.sortBy || 'name') as keyof Supplier;
        const direction = query.sortOrder === 'desc' ? -1 : 1;
        const rows = tables()
            .suppliers.filter((supplier) => matchesText(query.search, supplier.name, supplier.company, supplier.email, supplier.phone, supplier.category) && (!query.status || supplier.status === query.status) && (!query.category || query.category === 'all' || supplier.category === query.category))
            .sort((left, right) => {
                const a = left[sortBy] ?? '';
                const b = right[sortBy] ?? '';
                return (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b))) * direction;
            });
        const page = paginate(rows, query.page, query.limit, 10);
        return {
            suppliers: clone(page.rows),
            total: page.total,
            page: page.page,
            totalPages: page.totalPages,
        };
    }

    async getById(id: string): Promise<Supplier> {
        await delay();
        const supplier = tables().suppliers.find((item) => item.id === id);
        if (!supplier) fail(404, 'Supplier not found');
        return clone(supplier);
    }

    async create(data: CreateSupplierData): Promise<Supplier> {
        await delay();
        return update((db) => {
            const now = nowIso();
            const supplier: Supplier = {
                id: newId('sup'),
                name: data.name,
                company: data.company,
                email: data.email,
                phone: data.phone || '',
                address: data.address || '',
                paymentTerms: data.paymentTerms || 'Net 15',
                category: data.category || 'General',
                status: data.status || 'active',
                notes: data.notes,
                totalPurchases: Number(data.totalPurchases) || 0,
                outstandingAmount: Number(data.outstandingAmount) || 0,
                createdAt: now,
                updatedAt: now,
            };
            db.suppliers.push(supplier);
            return clone(supplier);
        });
    }

    async update(id: string, data: UpdateSupplierData): Promise<Supplier> {
        await delay();
        return update((db) => {
            const supplier = db.suppliers.find((item) => item.id === id);
            if (!supplier) fail(404, 'Supplier not found');
            Object.assign(supplier, data, { updatedAt: nowIso() });
            return clone(supplier);
        });
    }

    async delete(id: string): Promise<void> {
        await delay();
        update((db) => {
            db.suppliers = db.suppliers.filter((supplier) => supplier.id !== id);
        });
    }

    async bulkDelete(ids: string[]): Promise<void> {
        await delay();
        update((db) => {
            db.suppliers = db.suppliers.filter((supplier) => !ids.includes(supplier.id));
        });
    }

    async getStats(): Promise<SupplierStats> {
        await delay();
        const suppliers = tables().suppliers;
        return {
            totalSuppliers: suppliers.length,
            activeSuppliers: suppliers.filter((supplier) => supplier.status === 'active').length,
            totalPurchases: suppliers.reduce((sum, supplier) => sum + Number(supplier.totalPurchases), 0),
            outstandingAmount: suppliers.reduce((sum, supplier) => sum + Number(supplier.outstandingAmount), 0),
            categories: [...new Set(suppliers.map((supplier) => supplier.category))],
        };
    }

    async updateStats(id: string, data: { totalPurchases?: number; outstandingAmount?: number; lastOrderDate?: string }): Promise<Supplier> {
        return this.update(id, data);
    }
}

export const supplierService = new SupplierService();
