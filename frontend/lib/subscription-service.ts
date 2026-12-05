import { clone, delay, fail, newId, nowIso } from './data/query';
import { tables, update } from './data/store';
import { SubscriptionStatus } from './types';
import { Subscription, SubscriptionPlan, ApiResponse } from './types';

export interface UpgradeSubscriptionRequest {
    plan: SubscriptionPlan;
    paymentMethodId?: string;
}

export interface CancelSubscriptionRequest {
    reason?: string;
}

const DAY = 86_400_000;

function status(subscription: Subscription) {
    const remaining = Math.ceil((Date.parse(subscription.endDate) - Date.now()) / DAY);
    const expired = remaining < 0 || subscription.status === SubscriptionStatus.EXPIRED || subscription.status === SubscriptionStatus.SUSPENDED;
    return {
        isActive: !expired,
        isExpired: expired,
        daysRemaining: Math.max(0, remaining),
        subscription: clone(subscription),
    };
}

export const subscriptionService = {
    // Get current subscription
    async getCurrentSubscription(): Promise<Subscription> {
        await delay();
        return clone(tables().subscription);
    },

    // Upgrade subscription
    async upgradeSubscription(data: UpgradeSubscriptionRequest): Promise<ApiResponse> {
        await delay();
        update((db) => {
            const plan = db.plans.find((item) => item.planType === data.plan);
            if (!plan) fail(404, 'Plan not found');
            Object.assign(db.subscription, {
                plan: plan.planType,
                price: plan.price,
                status: SubscriptionStatus.ACTIVE,
            });
        });
        return { message: 'Subscription upgraded' };
    },

    // Cancel subscription
    async cancelSubscription(_data?: CancelSubscriptionRequest): Promise<ApiResponse> {
        await delay();
        update((db) => {
            db.subscription.status = SubscriptionStatus.CANCELLED;
            db.subscription.autoRenew = false;
        });
        return {
            message: 'Subscription cancelled. Access continues until the end of the current period.',
        };
    },

    // Renew subscription
    async renewSubscription(): Promise<ApiResponse> {
        await delay();
        update((db) => {
            const plan = db.plans.find((item) => item.planType === db.subscription.plan);
            const start = Math.max(Date.now(), Date.parse(db.subscription.endDate));
            db.subscription.status = SubscriptionStatus.ACTIVE;
            db.subscription.autoRenew = true;
            db.subscription.endDate = new Date(start + (plan?.durationDays || 30) * DAY).toISOString();
        });
        return { message: 'Subscription renewed' };
    },

    // Check subscription status
    async checkStatus(): Promise<{
        isActive: boolean;
        isExpired: boolean;
        daysRemaining: number;
        subscription: Subscription;
    }> {
        await delay(60);
        return status(tables().subscription);
    },

    // Get subscription plans
    async getPlans(): Promise<{
        plans: Array<{
            id: string;
            name: string;
            planType: SubscriptionPlan;
            description: string;
            price: number;
            currency: string;
            durationDays: number;
            features: string[];
            maxUsers: number | null;
            maxInventoryItems: number | null;
            isActive: boolean;
            isPopular: boolean;
        }>;
    }> {
        await delay();
        return { plans: clone(tables().plans) };
    },

    // Purchase a plan. Recorded locally and confirmed straight away (no payment gateway in this build).
    async purchaseSubscription(data: { planType: SubscriptionPlan; payerReference: string; paymentMethod?: 'bkash' | 'sslcommerz' }): Promise<{ paymentUrl: string; paymentId: string; merchantInvoiceNumber: string }> {
        await delay(500);
        const method = data.paymentMethod || 'bkash';
        const payment = update((db) => {
            const plan = db.plans.find((item) => item.planType === data.planType);
            if (!plan) fail(404, 'Plan not found');
            const now = nowIso();
            const start = Math.max(Date.now(), Date.parse(db.subscription.endDate) || Date.now());
            Object.assign(db.subscription, {
                plan: plan.planType,
                price: plan.price,
                status: SubscriptionStatus.ACTIVE,
                startDate: db.subscription.plan === plan.planType ? db.subscription.startDate : now,
                endDate: new Date(start + plan.durationDays * DAY).toISOString(),
                autoRenew: true,
            });
            const record = {
                id: newId('pay'),
                paymentId: newId('PAY').toUpperCase(),
                invoiceNumber: `STK-${new Date().getFullYear()}${String(db.payments.length + 41).padStart(4, '0')}`,
                amount: plan.price,
                currency: plan.currency,
                status: 'completed',
                paymentMethod: method,
                transactionId: newId('TX').toUpperCase(),
                cardType: method === 'sslcommerz' ? 'VISA' : undefined,
                paymentDate: now,
                createdAt: now,
                planType: plan.planType,
            };
            db.payments.push(record);
            return record;
        });
        const idParam = method === 'sslcommerz' ? 'tran_id' : 'paymentID';
        return {
            paymentUrl: `/payments/success?${idParam}=${payment.paymentId}&status=success&paymentMethod=${method}`,
            paymentId: payment.paymentId,
            merchantInvoiceNumber: payment.invoiceNumber,
        };
    },

    // Get payment history
    async getPaymentHistory(): Promise<
        Array<{
            id: string;
            paymentId: string;
            invoiceNumber: string;
            amount: number;
            currency: string;
            status: string;
            paymentMethod: string;
            transactionId: string;
            cardType?: string;
            paymentDate: string;
            createdAt: string;
        }>
    > {
        await delay();
        return clone([...tables().payments].sort((left, right) => right.paymentDate.localeCompare(left.paymentDate)));
    },

    // Get invoice data for a payment
    async getInvoice(paymentId: string): Promise<{
        invoiceNumber: string;
        paymentId: string;
        transactionId: string;
        paymentMethod: string;
        paymentDate: string;
        amount: number;
        currency: string;
        status: string;
        organization: {
            name: string;
            phone: string;
            address: string;
            city: string;
            country: string;
        };
        subscription: {
            plan: string;
            planName: string;
            features: string[];
        };
        cardType?: string;
    }> {
        await delay();
        const data = tables();
        const payment = data.payments.find((item) => item.paymentId === paymentId || item.id === paymentId);
        if (!payment) fail(404, 'Payment not found');
        const plan = data.plans.find((item) => item.planType === payment.planType);
        const { organization } = data;
        return {
            invoiceNumber: payment.invoiceNumber,
            paymentId: payment.paymentId,
            transactionId: payment.transactionId,
            paymentMethod: payment.paymentMethod,
            paymentDate: payment.paymentDate,
            amount: payment.amount,
            currency: payment.currency,
            status: payment.status,
            organization: {
                name: organization.name,
                phone: organization.phone || '',
                address: organization.address || '',
                city: organization.city || '',
                country: organization.country || '',
            },
            subscription: {
                plan: payment.planType,
                planName: plan?.name || payment.planType,
                features: plan?.features || [],
            },
            cardType: payment.cardType,
        };
    },
};
