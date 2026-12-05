import { clone, delay, fail, inDateRange, matchesText, newId, nowIso, paginate } from './data/query';
import { tables, update, type DataTables, type StoredDelivery } from './data/store';
const encodePathSegment = (value: string | number): string => encodeURIComponent(String(value));

export interface CreateDeliveryData {
    orderId: string;
    customerName: string;
    customerPhone: string;
    deliveryAddress: string;
    deliveryCity?: string;
    deliveryState?: string;
    deliveryZipCode?: string;
    deliveryType?: 'standard' | 'express' | 'same_day' | 'pickup';
    estimatedDeliveryDate: string;
    driverName?: string;
    driverPhone?: string;
    vehicleNumber?: string;
    courierService?: string;
    deliveryFee?: number;
    notes?: string;
    deliveryInstructions?: string;
    // New courier fields
    courierProvider?: 'steadfast' | 'pathao' | 'paperfly';
    codAmount?: number; // Cash on Delivery amount for Steadfast
    alternativePhone?: string; // Alternative phone number
    itemDescription?: string; // Items description
    totalLot?: number; // Total lot/quantity
    steadfastDeliveryType?: 0 | 1; // 0 = home delivery, 1 = point delivery/hub pickup
    courierOptions?: {
        recipient_city?: string | number;
        recipient_zone?: string | number;
        recipient_area?: string | number;
        store_id?: number;
        item_description?: string;
        item_quantity?: number;
        item_weight?: number;
        delivery_type?: number;
        special_instruction?: string;
    };
}

export interface UpdateDeliveryData {
    status?: 'pending' | 'assigned' | 'picked_up' | 'in_transit' | 'delivered' | 'failed' | 'returned';
    estimatedDeliveryDate?: string;
    actualDeliveryDate?: string;
    driverName?: string;
    driverPhone?: string;
    vehicleNumber?: string;
    trackingNumber?: string;
    courierService?: string;
    deliveryFee?: number;
    notes?: string;
    deliveryInstructions?: string;
}

export interface Delivery {
    id: string;
    deliveryNumber: string;
    orderId: string;
    customerName: string;
    customerPhone: string;
    deliveryAddress: string;
    deliveryCity?: string;
    deliveryState?: string;
    deliveryZipCode?: string;
    status: 'pending' | 'assigned' | 'picked_up' | 'in_transit' | 'delivered' | 'failed' | 'returned';
    deliveryType: 'standard' | 'express' | 'same_day' | 'pickup';
    estimatedDeliveryDate: string;
    actualDeliveryDate?: string;
    driverName?: string;
    driverPhone?: string;
    vehicleNumber?: string;
    trackingNumber?: string;
    courierService?: string;
    deliveryFee: number;
    notes?: string;
    deliveryInstructions?: string;
    // New courier fields
    courierProvider?: 'steadfast' | 'paperfly' | 'pathao';
    courierConsignmentId?: string;
    courierTrackingCode?: string;
    courierInvoice?: string;
    courierStatus?: string;
    createdAt: string;
    updatedAt: string;
}

export interface DeliveryQuery {
    search?: string;
    status?: string;
    deliveryType?: string;
    driverName?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
}

export interface DeliveriesResponse {
    deliveries: Delivery[];
    total: number;
    page: number;
    totalPages: number;
}

export interface DeliveryStats {
    total: number;
    pending: number;
    assigned: number;
    pickedUp: number;
    inTransit: number;
    delivered: number;
    failed: number;
    returned: number;
    totalFees: number;
}

const COURIER_NAMES = {
    steadfast: 'Steadfast Courier',
    pathao: 'Pathao Courier',
    paperfly: 'Paperfly',
} as const;

/** Reference data for the Pathao address pickers (a subset of Dhaka). */
const PATHAO = {
    stores: [
        {
            store_id: 101,
            store_name: 'Shapla Mart — Dhanmondi',
            store_address: 'House 12, Road 5, Dhanmondi, Dhaka',
            is_default_store: true,
        },
    ],
    cities: [
        { city_id: 1, city_name: 'Dhaka' },
        { city_id: 2, city_name: 'Chattogram' },
        { city_id: 3, city_name: 'Gazipur' },
        { city_id: 4, city_name: 'Narayanganj' },
    ],
    zones: {
        1: [
            { zone_id: 11, zone_name: 'Dhanmondi' },
            { zone_id: 12, zone_name: 'Mohammadpur' },
            { zone_id: 13, zone_name: 'Mirpur' },
            { zone_id: 14, zone_name: 'Gulshan' },
            { zone_id: 15, zone_name: 'Uttara' },
            { zone_id: 16, zone_name: 'Banani' },
        ],
        2: [
            { zone_id: 21, zone_name: 'Agrabad' },
            { zone_id: 22, zone_name: 'Panchlaish' },
        ],
        3: [
            { zone_id: 31, zone_name: 'Tongi' },
            { zone_id: 32, zone_name: 'Joydebpur' },
        ],
        4: [
            { zone_id: 41, zone_name: 'Fatullah' },
            { zone_id: 42, zone_name: 'Siddhirganj' },
        ],
    } as Record<number, Array<{ zone_id: number; zone_name: string }>>,
    areas: (zoneId: number) =>
        ['Road 1–10', 'Road 11–20', 'Bazar area', 'Housing society'].map((name, index) => ({
            area_id: zoneId * 10 + index + 1,
            area_name: name,
            home_delivery_available: true,
            pickup_available: true,
        })),
};

const toDelivery = ({ timeline: _timeline, ...delivery }: StoredDelivery): Delivery => delivery;

function findDelivery(data: DataTables, id: string) {
    const delivery = data.deliveries.find((item) => item.id === id);
    if (!delivery) fail(404, 'Delivery not found');
    return delivery;
}

function findByTracking(data: DataTables, code: string) {
    const needle = code.trim().toLowerCase();
    return data.deliveries.find((delivery) => delivery.trackingNumber?.toLowerCase() === needle || delivery.courierTrackingCode?.toLowerCase() === needle || delivery.courierConsignmentId?.toLowerCase() === needle || delivery.courierInvoice?.toLowerCase() === needle || data.orders.find((order) => order.id === delivery.orderId)?.paperflyOrderNumber?.toLowerCase() === needle);
}

function insertDelivery(data: DataTables, input: CreateDeliveryData, viaCourier: boolean) {
    const order = data.orders.find((item) => item.id === input.orderId);
    const highest = data.deliveries.reduce((max, delivery) => Math.max(max, Number(delivery.deliveryNumber.replace(/\D/g, '')) || 0), 5000);
    const now = nowIso();
    const provider = viaCourier ? input.courierProvider : undefined;
    const code = provider ? `${provider.slice(0, 2).toUpperCase()}${Math.floor(1_000_000 + Math.random() * 8_999_999)}` : undefined;
    const delivery: StoredDelivery = {
        id: newId('del'),
        deliveryNumber: `DL-${highest + 1}`,
        orderId: input.orderId,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        deliveryAddress: input.deliveryAddress,
        deliveryCity: input.deliveryCity,
        deliveryState: input.deliveryState,
        deliveryZipCode: input.deliveryZipCode,
        status: provider ? 'assigned' : 'pending',
        deliveryType: input.deliveryType || 'standard',
        estimatedDeliveryDate: input.estimatedDeliveryDate || new Date(Date.now() + 2 * 86_400_000).toISOString(),
        driverName: input.driverName,
        driverPhone: input.driverPhone,
        vehicleNumber: input.vehicleNumber,
        trackingNumber: code,
        courierService: provider ? COURIER_NAMES[provider] : input.courierService,
        deliveryFee: Number(input.deliveryFee) || 0,
        notes: input.notes,
        deliveryInstructions: input.deliveryInstructions,
        courierProvider: provider,
        courierConsignmentId: provider ? `C${Math.floor(10_000_000 + Math.random() * 89_999_999)}` : undefined,
        courierTrackingCode: code,
        courierStatus: provider ? 'assigned' : 'pending',
        timeline: [
            {
                status: 'pending',
                note: provider ? `Parcel booked with ${COURIER_NAMES[provider]}` : 'Delivery created',
                at: now,
            },
            ...(provider ? [{ status: 'assigned', note: 'Rider will collect from the shop', at: now }] : []),
        ],
        createdAt: now,
        updatedAt: now,
    };
    data.deliveries.push(delivery);
    if (order) {
        order.courierService = provider || order.courierService;
        order.trackingNumber = code || order.trackingNumber;
        order.trackingStatus = delivery.status;
        if (provider === 'paperfly') order.paperflyOrderNumber = `PF${Math.floor(100_000 + Math.random() * 899_999)}`;
        if (order.status === 'pending' || order.status === 'confirmed') order.status = 'processing';
        order.updatedAt = now;
    }
    return delivery;
}

function statusPayload(delivery: StoredDelivery) {
    const latest = delivery.timeline.at(-1);
    return {
        status: latest?.note || delivery.status,
        mappedStatus: delivery.status,
        timeline: delivery.timeline,
    };
}

class DeliveryService {
    // Pathao tracking, read from the delivery's timeline
    async trackPathaoDelivery(consignmentId: string, phoneNo: string): Promise<any> {
        await delay();
        const data = tables();
        const delivery = findByTracking(data, consignmentId);
        if (!delivery) fail(404, 'No parcel found for this tracking number');
        return {
            data: {
                order: {
                    consignment_id: delivery.courierConsignmentId,
                    recipient_name: delivery.customerName,
                    recipient_phone: phoneNo,
                    transfer_status: delivery.status,
                },
                display_status: delivery.timeline.at(-1)?.note,
                state: { name: delivery.status.replaceAll('_', ' ') },
                log: [...delivery.timeline].reverse().map((entry) => ({
                    desc: entry.note,
                    created_at: new Date(entry.at).toLocaleString('en-GB'),
                })),
            },
        };
    }

    async createDelivery(data: CreateDeliveryData): Promise<Delivery> {
        await delay();
        return update((db) => clone(toDelivery(insertDelivery(db, data, false))));
    }

    async getDeliveries(query: DeliveryQuery = {}): Promise<DeliveriesResponse> {
        await delay();
        const rows = tables()
            .deliveries.filter((delivery) => matchesText(query.search, delivery.deliveryNumber, delivery.customerName, delivery.customerPhone, delivery.trackingNumber, delivery.deliveryAddress) && (!query.status || query.status === 'all' || delivery.status === query.status) && (!query.deliveryType || delivery.deliveryType === query.deliveryType) && (!query.driverName || delivery.driverName === query.driverName) && (!query.startDate && !query.endDate ? true : inDateRange(delivery.createdAt, query.startDate, query.endDate)))
            .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
        const page = paginate(rows, query.page, query.limit, 50);
        return {
            deliveries: clone(page.rows.map(toDelivery)),
            total: page.total,
            page: page.page,
            totalPages: page.totalPages,
        };
    }

    async getDelivery(id: string): Promise<Delivery> {
        await delay();
        return clone(toDelivery(findDelivery(tables(), id)));
    }

    async getDeliveryByOrderId(orderId: string): Promise<Delivery | null> {
        await delay();
        const delivery = tables().deliveries.find((item) => item.orderId === orderId);
        return delivery ? clone(toDelivery(delivery)) : null;
    }

    async updateDelivery(id: string, data: UpdateDeliveryData): Promise<Delivery> {
        await delay();
        return update((db) => {
            const delivery = findDelivery(db, id);
            const previous = delivery.status;
            Object.assign(delivery, data, { updatedAt: nowIso() });
            if (data.status && data.status !== previous) {
                delivery.courierStatus = data.status;
                delivery.timeline.push({
                    status: data.status,
                    note: `Status changed to ${data.status.replaceAll('_', ' ')}`,
                    at: nowIso(),
                });
                if (data.status === 'delivered') delivery.actualDeliveryDate = delivery.actualDeliveryDate || nowIso();
                const order = db.orders.find((item) => item.id === delivery.orderId);
                const orderStatus: Record<string, string> = {
                    in_transit: 'shipped',
                    picked_up: 'shipped',
                    delivered: 'delivered',
                    returned: 'returned',
                };
                if (order && orderStatus[data.status]) {
                    order.status = orderStatus[data.status];
                    if (data.status === 'delivered' && order.paymentStatus !== 'paid') {
                        order.paymentStatus = 'paid';
                        order.paidAmount = order.total;
                    }
                    order.updatedAt = nowIso();
                }
            }
            return clone(toDelivery(delivery));
        });
    }

    async deleteDelivery(id: string): Promise<void> {
        await delay();
        update((db) => {
            db.deliveries = db.deliveries.filter((delivery) => delivery.id !== id);
        });
    }

    async getDeliveryStats(): Promise<DeliveryStats> {
        await delay();
        const deliveries = tables().deliveries;
        const count = (status: Delivery['status']) => deliveries.filter((delivery) => delivery.status === status).length;
        return {
            total: deliveries.length,
            pending: count('pending'),
            assigned: count('assigned'),
            pickedUp: count('picked_up'),
            inTransit: count('in_transit'),
            delivered: count('delivered'),
            failed: count('failed'),
            returned: count('returned'),
            totalFees: deliveries.reduce((total, delivery) => total + Number(delivery.deliveryFee), 0),
        };
    }

    async trackDelivery(trackingNumber: string): Promise<Delivery> {
        await delay();
        const delivery = findByTracking(tables(), trackingNumber);
        if (!delivery) fail(404, 'No delivery found for this tracking number');
        return clone(toDelivery(delivery));
    }

    async getDeliveriesByDriver(driverName: string): Promise<Delivery[]> {
        await delay();
        return clone(
            tables()
                .deliveries.filter((delivery) => delivery.driverName === driverName)
                .map(toDelivery)
        );
    }

    // Courier bookings
    async createCourierDelivery(data: CreateDeliveryData): Promise<Delivery> {
        await delay();
        if (!data.courierProvider) fail(400, 'Choose a courier provider');
        return update((db) => clone(toDelivery(insertDelivery(db, data, true))));
    }

    async getAvailableCourierProviders(): Promise<{
        providers: Array<'steadfast' | 'pathao' | 'paperfly'>;
    }> {
        await delay(60);
        const organization = tables().organization;
        const providers: Array<'steadfast' | 'pathao' | 'paperfly'> = ['paperfly'];
        if (organization.steadfastApiKey) providers.unshift('steadfast');
        if (organization.pathaoClientId) providers.splice(providers.length - 1, 0, 'pathao');
        return { providers };
    }

    async getPathaoStores(): Promise<any> {
        await delay(60);
        return PATHAO.stores;
    }

    async getPathaoCities(): Promise<any> {
        await delay(60);
        return PATHAO.cities;
    }

    async getPathaoZones(cityId: string | number): Promise<any> {
        await delay(60);
        return PATHAO.zones[Number(cityId)] || [];
    }

    async getPathaoAreas(zoneId: string | number): Promise<any> {
        await delay(60);
        return PATHAO.areas(Number(zoneId));
    }

    async getPathaoPricePlan(payload: { store_id: number | string; item_type: number | string; delivery_type: number | string; item_weight: number | string; recipient_city: number | string; recipient_zone: number | string }): Promise<any> {
        await delay();
        const insideDhaka = Number(payload.recipient_city) === 1;
        const weight = Math.max(0.5, Number(payload.item_weight) || 0.5);
        const base = insideDhaka ? 60 : 110;
        const price = base + Math.max(0, Math.ceil(weight - 1)) * 15 + (Number(payload.delivery_type) === 12 ? 40 : 0);
        return {
            data: {
                price,
                discount: 0,
                promo_discount: 0,
                plan_id: insideDhaka ? 69 : 70,
                cod_enabled: 1,
                cod_percentage: 0.01,
                additional_charge: 0,
                final_price: price,
            },
        };
    }

    async getCourierBalance(provider: 'steadfast' | 'paperfly' | 'pathao'): Promise<{
        provider: string;
        balance: number;
    }> {
        await delay();
        const delivered = tables().deliveries.filter((delivery) => delivery.courierProvider === provider && delivery.status === 'delivered');
        const collected = delivered.reduce((total, delivery) => {
            const order = tables().orders.find((item) => item.id === delivery.orderId);
            return total + Number(order?.total || 0) - Number(delivery.deliveryFee);
        }, 0);
        return { provider, balance: Math.max(0, Math.round(collected * 0.18)) };
    }

    async syncCourierStatus(id: string): Promise<Delivery> {
        await delay();
        return clone(toDelivery(findDelivery(tables(), id)));
    }

    async bulkSyncCourierStatus(provider?: 'steadfast' | 'paperfly' | 'pathao'): Promise<{
        updated: number;
        failed: number;
    }> {
        await delay();
        const count = tables().deliveries.filter((delivery) => !provider || delivery.courierProvider === provider).length;
        return { updated: count, failed: 0 };
    }

    async trackCourierDelivery(
        provider: 'steadfast' | 'paperfly' | 'pathao',
        trackingCode: string
    ): Promise<{
        provider: string;
        trackingCode: string;
        status: string;
        mappedStatus: string;
        data?: any;
    }> {
        await delay();
        const delivery = findByTracking(tables(), trackingCode);
        if (!delivery) fail(404, 'No parcel found for this tracking code');
        const payload = statusPayload(delivery);
        return {
            provider,
            trackingCode,
            status: payload.status,
            mappedStatus: payload.mappedStatus,
            data: { timeline: payload.timeline },
        };
    }

    async trackPaperflyDelivery(orderNumber: string): Promise<{
        provider: string;
        orderNumber: string;
        status: string;
        data?: any;
    }> {
        await delay();
        const data = tables();
        const delivery = findByTracking(data, orderNumber);
        if (!delivery) fail(404, 'No Paperfly parcel found');
        const label: Record<string, string> = {
            pending: 'Pickup Request Sent',
            assigned: 'Pickup Request Sent',
            picked_up: 'Parcel Picked',
            in_transit: 'On the way to delivery',
            delivered: 'Delivered',
            returned: 'Returned',
            failed: 'On Hold',
        };
        return {
            provider: 'paperfly',
            orderNumber,
            status: label[delivery.status] || delivery.status,
            data: {
                status: label[delivery.status] || delivery.status,
                order_number: orderNumber,
                timeline: delivery.timeline.map((entry) => ({
                    status: label[entry.status] || entry.status,
                    date: entry.at,
                    note: entry.note,
                })),
            },
        };
    }

    // Bring local orders in line with their Paperfly parcel status
    async syncPaperflyOrderStatus(
        paperflyOrderNumber: string,
        orderId: string
    ): Promise<{
        success: boolean;
        updatedOrder?: any;
        error?: string;
    }> {
        const tracking = await this.trackPaperflyDelivery(paperflyOrderNumber).catch(() => null);
        if (!tracking) return { success: false, error: 'No tracking data found' };
        const orderStatus: Record<string, string> = {
            Delivered: 'delivered',
            'On the way to delivery': 'shipped',
            'Parcel Picked': 'processing',
            'Pickup Request Sent': 'processing',
            Returned: 'returned',
        };
        const updatedOrder = update((db) => {
            const order = db.orders.find((item) => item.id === orderId);
            if (!order) return undefined;
            order.status = orderStatus[tracking.status] || order.status;
            if (order.status === 'delivered') {
                order.paymentStatus = 'paid';
                order.paidAmount = order.total;
            }
            order.trackingNumber = order.trackingNumber || paperflyOrderNumber;
            order.courierService = 'paperfly';
            order.paperflyOrderNumber = paperflyOrderNumber;
            order.updatedAt = nowIso();
            return clone(order);
        });
        return updatedOrder ? { success: true, updatedOrder } : { success: false, error: 'Order not found' };
    }

    async syncAllPaperflyOrders(): Promise<{
        success: boolean;
        syncedCount: number;
        errors: string[];
    }> {
        const orders = tables().orders.filter((order) => order.paperflyOrderNumber || order.courierService === 'paperfly');
        let syncedCount = 0;
        const errors: string[] = [];
        for (const order of orders) {
            const reference = order.paperflyOrderNumber || order.trackingNumber;
            if (!reference) continue;
            const result = await this.syncPaperflyOrderStatus(reference, order.id);
            if (result.success) syncedCount++;
            else errors.push(`Order ${order.orderNumber}: ${result.error}`);
        }
        return { success: true, syncedCount, errors };
    }

    // Convenience method to check if courier is available
    async isCourierAvailable(): Promise<boolean> {
        const { providers } = await this.getAvailableCourierProviders();
        return providers.length > 0;
    }
}

export const deliveryService = new DeliveryService();
