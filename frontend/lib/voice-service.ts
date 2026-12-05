import intents from '@/DemoData/ai/voice-intents.json';
import { delay } from './data/query';
import { tables } from './data/store';
import { resolvePeriod, withinPeriod } from './data/query';
import type { CreateProductData } from './inventory-service';

export interface InventoryVoiceResult {
    mode: 'inventory';
    action: 'create_product' | 'unknown';
    transcript: string;
    product: Partial<CreateProductData>;
    missingFields: string[];
    summary: string;
}

export interface PosVoiceItem {
    requestedName: string;
    quantity: number;
    matched: boolean;
    productId?: string;
    productName?: string;
    price?: number;
    availableStock?: number;
}

export interface PosVoiceResult {
    mode: 'pos';
    action: 'prepare_invoice' | 'update_cart' | 'unknown';
    transcript: string;
    items: PosVoiceItem[];
    paymentMethod?: 'cash' | 'card' | 'mobile' | 'cod';
    deliveryType?: 'pickup' | 'delivery';
    customerName?: string;
    customerPhone?: string;
    generateInvoice: boolean;
    summary: string;
}

export interface AssistantVoiceResult {
    mode: 'assistant';
    action: 'answer';
    intent: string;
    period: string;
    answer: string;
    metrics: Array<{ label: string; value: string }>;
    items: Array<{ label: string; value: string }>;
}

export type VoiceCommandResult = InventoryVoiceResult | PosVoiceResult | AssistantVoiceResult;

const BN_DIGITS: Record<string, string> = {
    '০': '0',
    '১': '1',
    '২': '2',
    '৩': '3',
    '৪': '4',
    '৫': '5',
    '৬': '6',
    '৭': '7',
    '৮': '8',
    '৯': '9',
};
const normalise = (text: string) =>
    text
        .toLowerCase()
        .replace(/[০-৯]/g, (digit) => BN_DIGITS[digit])
        .replace(/[,.;!?।]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
const has = (text: string, words: string[]) => words.some((word) => text.includes(word.toLowerCase()));
const numberWords = intents.numberWords as Record<string, number>;
const aliases = intents.productAliases as Record<string, string[]>;
const money = (value: number) => `৳${Math.round(value).toLocaleString('en-IN')}`;

/** Quantity spoken just before a product mention ("2 rice", "দুই কেজি চাল"). */
function quantityBefore(words: string[], index: number) {
    for (let back = 1; back <= 3 && index - back >= 0; back++) {
        const word = words[index - back];
        if (/^\d+(\.\d+)?$/.test(word)) return Number(word);
        if (numberWords[word] !== undefined) return numberWords[word];
    }
    return 1;
}

function findItems(transcript: string): PosVoiceItem[] {
    const text = normalise(transcript);
    const words = text.split(' ');
    const products = tables().products;
    const found = new Map<string, PosVoiceItem>();
    for (const [productId, names] of Object.entries(aliases)) {
        for (const alias of [...names].sort((left, right) => right.length - left.length)) {
            const position = text.indexOf(alias.toLowerCase());
            if (position < 0) continue;
            const wordIndex = text.slice(0, position).split(' ').filter(Boolean).length;
            const product = products.find((item) => item.id === productId);
            if (!product || found.has(productId)) break;
            found.set(productId, {
                requestedName: alias,
                quantity: quantityBefore(words, wordIndex),
                matched: true,
                productId,
                productName: product.name,
                price: product.price,
                availableStock: product.stock,
            });
            break;
        }
    }
    return [...found.values()];
}

function interpretPos(transcript: string): PosVoiceResult {
    const text = normalise(transcript);
    const items = findItems(transcript);
    const payment = Object.entries(intents.paymentWords).find(([, words]) => has(text, words))?.[0] as PosVoiceResult['paymentMethod'];
    const deliveryType = has(text, intents.deliveryWords.pickup) ? 'pickup' : has(text, intents.deliveryWords.delivery) ? 'delivery' : undefined;
    const generateInvoice = has(text, intents.invoiceWords);
    const phone = text.replace(/\s/g, '').match(/(\+?880|0)1\d{9}/)?.[0];
    const nameMatch = transcript.match(/(?:for|customer|name is|নাম)\s+([A-Za-zঀ-৿]+(?:\s+[A-Za-zঀ-৿]+)?)/i);
    const total = items.reduce((sum, item) => sum + (item.price || 0) * item.quantity, 0);
    const unknown = !items.length;
    return {
        mode: 'pos',
        action: unknown ? 'unknown' : generateInvoice ? 'prepare_invoice' : 'update_cart',
        transcript,
        items,
        paymentMethod: payment,
        deliveryType,
        customerName: nameMatch?.[1],
        customerPhone: phone,
        generateInvoice,
        summary: unknown ? 'I could not find any products in that request. Try "2 rice and 1 soybean oil, cash".' : `Added ${items.map((item) => `${item.quantity} × ${item.productName}`).join(', ')} — ${money(total)}${payment ? `, paid by ${payment}` : ''}.`,
    };
}

function interpretInventory(transcript: string): InventoryVoiceResult {
    const text = normalise(transcript);
    const categories = tables().categories.map((category) => category.name);
    const numberAfter = (words: string[]) => {
        for (const word of words) {
            const match = text.match(new RegExp(`${word}\\D{0,12}(\\d+(?:\\.\\d+)?)`));
            if (match) return Number(match[1]);
        }
        return undefined;
    };
    const price = numberAfter(intents.priceWords);
    const cost = numberAfter(intents.costWords);
    const stock = numberAfter(intents.stockWords);
    const category = categories.find((name) => text.includes(name.toLowerCase().split(' ')[0])) || (has(text, ['soap', 'shampoo', 'সাবান']) ? 'Personal Care' : has(text, ['clean', 'detergent', 'পরিষ্কার']) ? 'Home Care' : has(text, ['milk', 'egg', 'দুধ', 'ডিম']) ? 'Fresh & Dairy' : has(text, ['chips', 'juice', 'biscuit', 'চিপস']) ? 'Snacks & Drinks' : 'Groceries');
    const name = transcript
        .replace(/^(please\s+)?(add|create)\s+(a\s+)?(new\s+)?(product\s+)?(called\s+)?/i, '')
        .split(/\s+(price|priced|at|cost|costing|stock|with|for|taka|tk|দাম|টাকা)\b/i)[0]
        .replace(/[,.]$/, '')
        .trim();
    const product: Partial<CreateProductData> = {
        name: name ? name.charAt(0).toUpperCase() + name.slice(1) : undefined,
        category,
        price,
        cost: cost ?? (price ? Math.round(price * 0.8) : undefined),
        stock: stock ?? 0,
        unit: 'pcs',
        status: 'active',
    };
    const missingFields = (['name', 'price'] as const).filter((field) => !product[field]);
    return {
        mode: 'inventory',
        action: product.name ? 'create_product' : 'unknown',
        transcript,
        product,
        missingFields,
        summary: product.name ? `New product "${product.name}" in ${category}${price ? ` at ${money(price)}` : ''}${stock ? `, ${stock} in stock` : ''}.${missingFields.length ? ` Still needed: ${missingFields.join(', ')}.` : ''}` : 'Say something like "Add Mustard Oil 1 litre, price 280 taka, stock 20".',
    };
}

function interpretAssistant(transcript: string): AssistantVoiceResult {
    const text = normalise(transcript);
    const match = intents.assistantIntents.find((intent) => has(text, intent.keywords)) || intents.assistantIntents[0];
    const data = tables();
    const period = resolvePeriod(match.period === 'now' ? undefined : match.period);
    const sales = data.orders.filter((order) => order.status !== 'cancelled' && withinPeriod(order.createdAt, period));
    const revenue = sales.reduce((sum, order) => sum + Number(order.total), 0);
    const bn = /[ঀ-৿]/.test(transcript);
    const base = {
        mode: 'assistant' as const,
        action: 'answer' as const,
        intent: match.intent,
        period: period.label,
    };

    if (match.intent === 'low_stock') {
        const low = data.products.filter((product) => product.stock <= product.minStock).sort((left, right) => left.stock - right.stock);
        return {
            ...base,
            answer: bn
                ? `${low.length}টি পণ্যের স্টক কম। সবচেয়ে জরুরি: ${low
                      .slice(0, 3)
                      .map((p) => p.nameBn || p.name)
                      .join(', ')}।`
                : `${low.length} products are low or out of stock. Most urgent: ${low
                      .slice(0, 3)
                      .map((p) => p.name)
                      .join(', ')}.`,
            metrics: [
                { label: 'Low stock', value: String(low.filter((p) => p.stock > 0).length) },
                { label: 'Out of stock', value: String(low.filter((p) => p.stock <= 0).length) },
            ],
            items: low.slice(0, 6).map((product) => ({ label: product.name, value: `${product.stock} left` })),
        };
    }
    if (match.intent === 'pending_orders') {
        const pending = data.orders.filter((order) => ['pending', 'confirmed', 'processing'].includes(order.status));
        return {
            ...base,
            answer: bn ? `${pending.length}টি অর্ডার অপেক্ষায় আছে।` : `${pending.length} orders are waiting to be confirmed, packed or shipped.`,
            metrics: [
                { label: 'Waiting', value: String(pending.length) },
                {
                    label: 'Value',
                    value: money(pending.reduce((sum, order) => sum + Number(order.total), 0)),
                },
            ],
            items: pending
                .slice(-6)
                .reverse()
                .map((order) => ({
                    label: `${order.orderNumber} · ${order.customerName}`,
                    value: order.status,
                })),
        };
    }
    if (match.intent === 'expenses') {
        const expenses = data.expenses.filter((expense) => withinPeriod(expense.expenseDate, period));
        const total = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
        return {
            ...base,
            answer: bn ? `এই মাসে খরচ ${money(total)}।` : `You have spent ${money(total)} so far this month.`,
            metrics: [
                { label: 'Expenses', value: money(total) },
                { label: 'Entries', value: String(expenses.length) },
            ],
            items: expenses
                .slice(-5)
                .reverse()
                .map((expense) => ({ label: expense.title, value: money(expense.amount) })),
        };
    }
    const counts = new Map<string, { quantity: number; revenue: number }>();
    for (const order of sales)
        for (const item of order.items) {
            const entry = counts.get(item.productName) || { quantity: 0, revenue: 0 };
            entry.quantity += Number(item.quantity);
            entry.revenue += Number(item.total);
            counts.set(item.productName, entry);
        }
    const top = [...counts.entries()].sort((left, right) => right[1].revenue - left[1].revenue).slice(0, 5);
    if (match.intent === 'top_products') {
        return {
            ...base,
            answer: bn ? `সবচেয়ে বেশি বিক্রি: ${top[0]?.[0] || '—'}।` : `Your best seller ${period.label.toLowerCase()} is ${top[0]?.[0] || '—'}, with ${money(top[0]?.[1].revenue || 0)} in sales.`,
            metrics: [
                { label: 'Revenue', value: money(revenue) },
                { label: 'Orders', value: String(sales.length) },
            ],
            items: top.map(([name, entry]) => ({
                label: name,
                value: `${entry.quantity} sold · ${money(entry.revenue)}`,
            })),
        };
    }
    return {
        ...base,
        answer: bn ? `${period.label === 'Today' ? 'আজ' : 'এই সময়ে'} বিক্রি ${money(revenue)}, মোট ${sales.length}টি অর্ডার।` : `${period.label}: ${money(revenue)} in sales across ${sales.length} orders.`,
        metrics: [
            { label: 'Sales', value: money(revenue) },
            { label: 'Orders', value: String(sales.length) },
            { label: 'Average order', value: money(sales.length ? revenue / sales.length : 0) },
        ],
        items: top.map(([name, entry]) => ({ label: name, value: money(entry.revenue) })),
    };
}

class VoiceService {
    async interpret(mode: 'inventory', transcript: string): Promise<InventoryVoiceResult>;
    async interpret(mode: 'pos', transcript: string): Promise<PosVoiceResult>;
    async interpret(mode: 'assistant', transcript: string): Promise<AssistantVoiceResult>;
    async interpret(mode: 'inventory' | 'pos' | 'assistant', transcript: string): Promise<VoiceCommandResult> {
        await delay(500);
        if (mode === 'pos') return interpretPos(transcript);
        if (mode === 'inventory') return interpretInventory(transcript);
        return interpretAssistant(transcript);
    }

    /** Read a reply aloud with the browser's built-in speech synthesis. */
    async speakAloud(text: string, language: 'en-US' | 'bn-BD'): Promise<void> {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) throw new Error('Speech output is not supported in this browser');
        window.speechSynthesis.cancel();
        await new Promise<void>((resolve, reject) => {
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = language;
            const voice = window.speechSynthesis.getVoices().find((item) => item.lang.toLowerCase().startsWith(language.slice(0, 2)));
            if (voice) utterance.voice = voice;
            utterance.onend = () => resolve();
            utterance.onerror = (event) => (event.error === 'interrupted' || event.error === 'canceled' ? resolve() : reject(new Error(event.error)));
            window.speechSynthesis.speak(utterance);
        });
    }

    stopSpeaking() {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    }
}

export const voiceService = new VoiceService();
