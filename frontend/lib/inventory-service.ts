import { clone, delay, fail, matchesText, newId, nowIso, paginate } from './data/query';
import { tables, update, type DataTables } from './data/store';
export interface Product {
    id: string;
    slug?: string;
    name: string;
    nameBn?: string;
    sku?: string | null;
    description?: string;
    descriptionBn?: string;
    longDescription?: string;
    longDescriptionBn?: string;
    category: string;
    subcategory?: string;
    brand?: string;
    price: number;
    cost: number;
    stock: number;
    minStock: number;
    maxStock: number;
    unit?: string;
    weight?: number;
    weightUnit?: string;
    barcode?: string;
    image?: string;
    imageAltText?: string;
    imageAltTextBn?: string;
    storefrontVisible?: boolean;
    status: 'active' | 'inactive' | 'discontinued';
    trackStock: boolean;
    allowBackorder: boolean;
    taxRate?: number;
    supplier?: string;
    notes?: string;
    stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
    totalValue: number;
    profitMargin: number;
    createdAt: string;
    updatedAt: string;
}

export interface CreateProductData {
    name: string;
    sku?: string;
    description?: string;
    category: string;
    subcategory?: string;
    brand?: string;
    price: number;
    cost: number;
    stock?: number;
    minStock?: number;
    maxStock?: number;
    unit?: string;
    weight?: number;
    weightUnit?: string;
    barcode?: string;
    image?: string;
    status?: 'active' | 'inactive' | 'discontinued';
    trackStock?: boolean;
    allowBackorder?: boolean;
    taxRate?: number;
    supplier?: string;
    notes?: string;
}

export interface UpdateProductData extends Partial<CreateProductData> {}

export interface ProductQuery {
    search?: string;
    category?: string;
    brand?: string;
    supplier?: string;
    status?: 'active' | 'inactive' | 'discontinued';
    stockStatus?: 'in_stock' | 'low_stock' | 'out_of_stock';
    minPrice?: number;
    maxPrice?: number;
    minStock?: number;
    maxStock?: number;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
}

export interface ProductsResponse {
    data: Product[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    filters: {
        categories: string[];
        brands: string[];
        suppliers: string[];
    };
}

export interface InventoryStats {
    totalProducts: number;
    totalValue: number;
    lowStockCount: number;
    outOfStockCount: number;
    categoriesCount: number;
}

export interface StockMovement {
    id: string;
    type: 'purchase' | 'sale' | 'adjustment' | 'damage' | 'return' | 'transfer';
    quantity: number;
    previousStock: number;
    newStock: number;
    unitCost?: number;
    reference?: string;
    notes?: string;
    createdAt: string;
    user?: {
        id: string;
        email: string;
        firstName: string;
        lastName: string;
    };
}

export interface StockAdjustmentData {
    quantity: number;
    notes?: string;
    unitCost?: number;
}

export interface Category {
    id: string;
    name: string;
    description?: string;
    image?: string;
    isActive: boolean;
    sortOrder: number;
    createdAt: string;
    updatedAt: string;
}

export interface CreateCategoryData {
    name: string;
    description?: string;
    image?: string;
    isActive?: boolean;
}

export interface UpdateCategoryData extends Partial<CreateCategoryData> {}

const slugify = (value: string) =>
    value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

/** Fields the backend calculates for every product response. */
export function withDerivedFields(product: Product): Product {
    const stock = Number(product.stock) || 0;
    const minStock = Number(product.minStock) || 0;
    const price = Number(product.price) || 0;
    const cost = Number(product.cost) || 0;
    return {
        ...product,
        stockStatus: stock <= 0 ? 'out_of_stock' : stock <= minStock ? 'low_stock' : 'in_stock',
        totalValue: Math.round(stock * cost * 100) / 100,
        profitMargin: price ? Math.round(((price - cost) / price) * 10000) / 100 : 0,
    };
}

function findProduct(data: DataTables, id: string) {
    const product = data.products.find((item) => item.id === id);
    if (!product) fail(404, 'Product not found');
    return product;
}

function recordMovement(data: DataTables, product: Product, type: StockMovement['type'], quantity: number, notes?: string, extra: Partial<StockMovement> = {}) {
    const previousStock = product.stock;
    product.stock = Math.max(0, previousStock + quantity);
    product.updatedAt = nowIso();
    data.stockMovements.push({
        id: newId('mov'),
        productId: product.id,
        type,
        quantity,
        previousStock,
        newStock: product.stock,
        notes,
        createdAt: nowIso(),
        user: {
            id: data.user.id,
            email: data.user.email,
            firstName: data.user.firstName,
            lastName: data.user.lastName,
        },
        ...extra,
    });
    Object.assign(product, withDerivedFields(product));
}

/** Used by POS and storefront checkout to take sold items out of stock. */
export function deductStock(data: DataTables, lines: Array<{ productId: string; quantity: number }>, reference: string) {
    for (const line of lines) {
        const product = data.products.find((item) => item.id === line.productId);
        if (product?.trackStock) recordMovement(data, product, 'sale', -Math.abs(line.quantity), 'Sold', { reference });
    }
}

class InventoryService {
    // Product methods
    async getProducts(query: ProductQuery = {}): Promise<ProductsResponse> {
        await delay();
        const data = tables();
        let rows = data.products.map(withDerivedFields).filter((product) => matchesText(query.search, product.name, product.nameBn, product.sku, product.barcode, product.brand, product.category) && (!query.category || query.category === 'all' || product.category === query.category) && (!query.brand || product.brand === query.brand) && (!query.supplier || product.supplier === query.supplier) && (!query.status || product.status === query.status) && (!query.stockStatus || product.stockStatus === query.stockStatus) && (query.minPrice === undefined || product.price >= Number(query.minPrice)) && (query.maxPrice === undefined || product.price <= Number(query.maxPrice)) && (query.minStock === undefined || product.stock >= Number(query.minStock)) && (query.maxStock === undefined || product.stock <= Number(query.maxStock)));
        const sortBy = (query.sortBy || 'createdAt') as keyof Product;
        const direction = (query.sortOrder || 'DESC').toUpperCase() === 'ASC' ? 1 : -1;
        rows = rows.sort((left, right) => {
            const a = left[sortBy] ?? '';
            const b = right[sortBy] ?? '';
            return (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b))) * direction;
        });
        const page = paginate(rows, query.page, query.limit, 100);
        const unique = (values: Array<string | undefined>) => [...new Set(values.filter(Boolean) as string[])].sort();
        return {
            data: clone(page.rows),
            total: page.total,
            page: page.page,
            limit: page.limit,
            totalPages: page.totalPages,
            filters: {
                categories: unique(data.products.map((product) => product.category)),
                brands: unique(data.products.map((product) => product.brand)),
                suppliers: unique(data.products.map((product) => product.supplier)),
            },
        };
    }

    async getProduct(id: string): Promise<Product> {
        await delay();
        return clone(withDerivedFields(findProduct(tables(), id)));
    }

    async createProduct(data: CreateProductData): Promise<Product> {
        await delay();
        return update((db) => {
            if (data.sku && db.products.some((product) => product.sku === data.sku)) fail(409, 'A product with this SKU already exists');
            const now = nowIso();
            let slug = slugify(data.name) || newId('product');
            if (db.products.some((product) => product.slug === slug)) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
            const product = withDerivedFields({
                id: newId('prd'),
                slug,
                name: data.name,
                sku: data.sku || `SM-${2000 + db.products.length + 1}`,
                description: data.description,
                category: data.category,
                subcategory: data.subcategory,
                brand: data.brand,
                price: Number(data.price) || 0,
                cost: Number(data.cost) || 0,
                stock: Number(data.stock) || 0,
                minStock: Number(data.minStock ?? 5),
                maxStock: Number(data.maxStock ?? 100),
                unit: data.unit || 'pcs',
                weight: data.weight,
                weightUnit: data.weightUnit,
                barcode: data.barcode,
                image: data.image,
                storefrontVisible: true,
                status: data.status || 'active',
                trackStock: data.trackStock ?? true,
                allowBackorder: data.allowBackorder ?? false,
                taxRate: data.taxRate ?? 0,
                supplier: data.supplier,
                notes: data.notes,
                stockStatus: 'in_stock',
                totalValue: 0,
                profitMargin: 0,
                createdAt: now,
                updatedAt: now,
            });
            db.products.push(product);
            if (product.stock > 0) {
                db.stockMovements.push({
                    id: newId('mov'),
                    productId: product.id,
                    type: 'purchase',
                    quantity: product.stock,
                    previousStock: 0,
                    newStock: product.stock,
                    unitCost: product.cost,
                    notes: 'Opening stock',
                    createdAt: now,
                });
            }
            return clone(product);
        });
    }

    async updateProduct(id: string, data: UpdateProductData): Promise<Product> {
        await delay();
        return update((db) => {
            const product = findProduct(db, id);
            const previousStock = product.stock;
            const next = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
            Object.assign(product, next, { updatedAt: nowIso() });
            if (next.stock !== undefined && Number(next.stock) !== previousStock) {
                const newStock = Number(next.stock);
                product.stock = previousStock;
                recordMovement(db, product, 'adjustment', newStock - previousStock, 'Edited from product form');
            }
            Object.assign(product, withDerivedFields(product));
            return clone(product);
        });
    }

    async deleteProduct(id: string): Promise<void> {
        await delay();
        update((db) => {
            findProduct(db, id);
            db.products = db.products.filter((product) => product.id !== id);
        });
    }

    async bulkDeleteProducts(productIds: string[]): Promise<{ deleted: number }> {
        await delay();
        return update((db) => {
            const before = db.products.length;
            db.products = db.products.filter((product) => !productIds.includes(product.id));
            return { deleted: before - db.products.length };
        });
    }

    async adjustStock(id: string, data: StockAdjustmentData): Promise<Product> {
        await delay();
        return update((db) => {
            const product = findProduct(db, id);
            const quantity = Number(data.quantity) || 0;
            if (product.stock + quantity < 0) fail(400, 'Stock cannot go below zero');
            if (quantity > 0 && data.unitCost) product.cost = Number(data.unitCost);
            recordMovement(db, product, quantity > 0 ? 'purchase' : 'adjustment', quantity, data.notes || 'Manual stock adjustment', {
                unitCost: data.unitCost ? Number(data.unitCost) : undefined,
            });
            return clone(withDerivedFields(product));
        });
    }

    async generateBarcode(id: string): Promise<{ barcode: string }> {
        await delay();
        return update((db) => {
            const product = findProduct(db, id);
            const digits = `890${Date.now().toString().slice(-9)}`;
            const check = (10 - (digits.split('').reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0) % 10)) % 10;
            product.barcode = `${digits}${check}`;
            product.updatedAt = nowIso();
            return { barcode: product.barcode };
        });
    }

    async getStockMovements(id: string): Promise<StockMovement[]> {
        await delay();
        return clone(
            tables()
                .stockMovements.filter((movement) => movement.productId === id)
                .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
        );
    }

    async getInventoryStats(): Promise<InventoryStats> {
        await delay();
        const products = tables().products.map(withDerivedFields);
        return {
            totalProducts: products.length,
            totalValue: products.reduce((total, product) => total + product.totalValue, 0),
            lowStockCount: products.filter((product) => product.stockStatus === 'low_stock').length,
            outOfStockCount: products.filter((product) => product.stockStatus === 'out_of_stock').length,
            categoriesCount: new Set(products.map((product) => product.category)).size,
        };
    }

    async getProductCategories(): Promise<string[]> {
        await delay();
        const data = tables();
        return [...new Set([...data.categories.map((category) => category.name), ...data.products.map((product) => product.category)])];
    }

    // Category methods
    async getCategories(): Promise<Category[]> {
        await delay();
        return clone([...tables().categories].sort((left, right) => left.sortOrder - right.sortOrder));
    }

    async getCategory(id: string): Promise<Category> {
        await delay();
        const category = tables().categories.find((item) => item.id === id);
        if (!category) fail(404, 'Category not found');
        return clone(category);
    }

    async createCategory(data: CreateCategoryData): Promise<Category> {
        await delay();
        return update((db) => {
            if (db.categories.some((category) => category.name.toLowerCase() === data.name.trim().toLowerCase())) fail(409, 'A category with this name already exists');
            const now = nowIso();
            const category: Category = {
                id: newId('cat'),
                name: data.name.trim(),
                description: data.description,
                image: data.image,
                isActive: data.isActive ?? true,
                sortOrder: db.categories.length,
                createdAt: now,
                updatedAt: now,
            };
            db.categories.push(category);
            return clone(category);
        });
    }

    async updateCategory(id: string, data: UpdateCategoryData): Promise<Category> {
        await delay();
        return update((db) => {
            const category = db.categories.find((item) => item.id === id);
            if (!category) fail(404, 'Category not found');
            const previousName = category.name;
            Object.assign(category, data, { updatedAt: nowIso() });
            if (data.name && data.name !== previousName) {
                for (const product of db.products) if (product.category === previousName) product.category = data.name;
            }
            return clone(category);
        });
    }

    async deleteCategory(id: string): Promise<void> {
        await delay();
        update((db) => {
            const category = db.categories.find((item) => item.id === id);
            if (!category) fail(404, 'Category not found');
            if (db.products.some((product) => product.category === category.name)) fail(400, 'Move or delete the products in this category first');
            db.categories = db.categories.filter((item) => item.id !== id);
        });
    }
}

export const inventoryService = new InventoryService();
