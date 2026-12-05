import drafts from '@/DemoData/ai/website-drafts.json';
import { clone, delay, fail, newId, nowIso, paginate } from './data/query';
import { tables, update, type DataTables } from './data/store';
import { insertOrder } from './orders-service';
import type { Product } from './inventory-service';
import type { Order } from './orders-service';
import type { StorefrontSection, LocalizedText } from './storefront-types';
import type { Locale, SectionType, StorefrontAiSuggestion, StorefrontAsset, StorefrontDocument, StorefrontPage, StorefrontPageRevision, StorefrontPageType, StorefrontProduct, StorefrontQuote, StorefrontReceipt, StorefrontReviewIssue, StorefrontSite } from './storefront-types';

type Site = StorefrontSite & { redirects?: Record<string, string>; freeDeliveryThreshold?: number };
type Receipted = { confirmationToken?: string };

const RESERVED = new Set(['admin', 'api', 'www', 'app', 'store', 'mail', 'help', 'support', 'stokly']);
const PLACEHOLDER = /^(add |explain what|describe who|tell visitors)/i;

const activePages = (data: DataTables) => data.storefront.pages.filter((page) => !page.deletedAt);
const homePage = (data: DataTables) => activePages(data).find((page) => page.isHomePage);

function navigation(data: DataTables): StorefrontSite['navigation'] {
    return activePages(data)
        .filter((page) => page.status === 'published' && page.includeInNavigation && !page.isHomePage)
        .sort((left, right) => left.navigationOrder - right.navigationOrder)
        .map((page) => ({ slug: page.slug, label: page.navigationLabel, pageType: page.pageType }));
}

/** The site as the CMS endpoint returns it: settings plus the home page's draft and published documents. */
function cmsSite(data: DataTables): StorefrontSite {
    const home = homePage(data);
    return clone({
        ...data.storefront.site,
        draftDocument: home?.draftDocument,
        document: home?.publishedDocument,
        draftVersion: home?.draftVersion,
        publishedVersion: home?.publishedVersion,
        publishedAt: home?.publishedAt ?? data.storefront.site.publishedAt,
        navigation: navigation(data),
    });
}

function findPage(data: DataTables, id: string) {
    const page = data.storefront.pages.find((item) => item.id === id);
    if (!page) fail(404, 'Page not found');
    return page;
}

function addRevision(data: DataTables, page: StorefrontPage, origin: StorefrontPageRevision['origin']) {
    const list = (data.storefront.revisions[page.id] ||= []);
    list.unshift({
        id: newId('rev'),
        version: page.draftVersion,
        origin,
        authorId: data.user.id,
        createdAt: nowIso(),
        document: clone(page.draftDocument),
    });
    if (list.length > 20) list.length = 20;
}

function fillFacts(text: string, data: DataTables, facts: Record<string, unknown> = {}) {
    const organization = data.organization;
    const values: Record<string, string> = {
        purpose: String(facts.purpose || '').trim() || 'Fresh picks for your home',
        purposeBn: String(facts.purpose || '').trim() || 'আপনার ঘরের জন্য তাজা বাছাই',
        audience: String(facts.audience || '').trim() || 'families nearby',
        audienceBn: String(facts.audience || '').trim() || 'আশেপাশের পরিবারের',
        shop: organization.name,
        shopBn: organization.name === 'Shapla Mart' ? 'শাপলা মার্ট' : organization.name,
        city: organization.city || 'Dhaka',
        cityBn: organization.city === 'Dhaka' || !organization.city ? 'ঢাকায়' : organization.city,
        address: [organization.address, organization.city].filter(Boolean).join(', '),
        addressBn: 'বাড়ি ১২, রোড ৫, ধানমন্ডি, ঢাকা',
        phone: organization.phone || '',
    };
    return text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
}

function localized(value: LocalizedText | undefined, data: DataTables, facts?: Record<string, unknown>) {
    if (!value) return undefined;
    return {
        en: fillFacts(value.en, data, facts),
        ...(value.bn ? { bn: fillFacts(value.bn, data, facts) } : {}),
    };
}

/** A section built from the bundled copy templates, filled with the shop's own details. */
function sectionFromTemplate(type: SectionType, data: DataTables, facts?: Record<string, unknown>): StorefrontSection {
    const template = (drafts.sections as Record<string, Record<string, unknown>>)[type] || {};
    const content: StorefrontSection['content'] = {};
    for (const [key, value] of Object.entries(template)) {
        (content as Record<string, unknown>)[key] = value && typeof value === 'object' && 'en' in (value as object) ? localized(value as LocalizedText, data, facts) : value;
    }
    if (type === 'categoryNavigation') content.categories = data.categories.filter((category) => category.isActive).map((category) => category.name);
    return { id: newId(`sec-${type}`), type, visible: true, content };
}

function documentFrom(outline: SectionType[], data: DataTables, facts?: Record<string, unknown>): StorefrontDocument {
    const home = homePage(data)?.draftDocument;
    return {
        version: 1,
        header: home?.header || { showCatalog: true, showCart: true },
        footer: home?.footer || { text: { en: 'Thank you for visiting.' }, showContact: true },
        sections: outline.map((type) => sectionFromTemplate(type, data, facts)),
    };
}

function reviewDocument(page: StorefrontPage, document: StorefrontDocument = page.draftDocument): StorefrontReviewIssue[] {
    const issues: StorefrontReviewIssue[] = [];
    const visible = document.sections.filter((section) => section.visible);
    if (!visible.length)
        issues.push({
            severity: 'mustFix',
            code: 'EMPTY_PAGE',
            message: 'Add at least one visible section before publishing.',
        });
    const bangla = page.enabledLocales.includes('bn');
    for (const section of visible) {
        const { title, body, imageUrl, imageAlt } = section.content;
        const label = section.type.replace(/([A-Z])/g, ' $1').toLowerCase();
        if (['hero', 'imageText', 'promotionalBanner', 'announcement'].includes(section.type) && !title?.en?.trim())
            issues.push({
                severity: 'mustFix',
                code: 'MISSING_TITLE',
                message: `The ${label} section needs a title.`,
                sectionId: section.id,
                field: 'title',
            });
        for (const [field, value] of [
            ['title', title],
            ['body', body],
        ] as const) {
            if (value?.en && PLACEHOLDER.test(value.en.trim()))
                issues.push({
                    severity: 'mustFix',
                    code: 'PLACEHOLDER_TEXT',
                    message: `Replace the template text in the ${label} ${field}.`,
                    sectionId: section.id,
                    field,
                });
            if (bangla && value?.en?.trim() && !value.bn?.trim())
                issues.push({
                    severity: 'recommended',
                    code: 'MISSING_TRANSLATION',
                    message: `Add Bangla text for the ${label} ${field}; English will be shown instead.`,
                    sectionId: section.id,
                    field,
                });
        }
        if (imageUrl && !imageAlt?.en?.trim())
            issues.push({
                severity: 'recommended',
                code: 'MISSING_ALT',
                message: `Describe the ${label} image for screen readers.`,
                sectionId: section.id,
                field: 'imageAlt',
            });
    }
    if (!page.seoSettings?.title?.en?.trim())
        issues.push({
            severity: 'information',
            code: 'SEO_TITLE',
            message: 'Add a search title so the page looks good in Google and when shared.',
        });
    return issues;
}

const isVisibleOnline = (product: Product) => product.status === 'active' && product.storefrontVisible !== false;

function toStorefrontProduct(product: Product): StorefrontProduct {
    return {
        id: product.id,
        slug: product.slug || product.id,
        name: product.name,
        nameBn: product.nameBn,
        description: product.description,
        descriptionBn: product.descriptionBn,
        longDescription: product.longDescription,
        longDescriptionBn: product.longDescriptionBn,
        category: product.category,
        price: Number(product.price),
        image: product.image,
        imageAltText: product.imageAltText,
        imageAltTextBn: product.imageAltTextBn,
        available: !product.trackStock || product.allowBackorder || product.stock > 0,
        createdAt: product.createdAt,
        storefrontVisible: product.storefrontVisible !== false,
        needsAttention: !product.image || !product.nameBn,
    };
}

function publicSiteFor(data: DataTables, slug: string): StorefrontSite {
    const site = data.storefront.site as Site;
    if (site.slug !== slug) fail(404, 'Storefront not found');
    const base = cmsSite(data);
    const state = site.status === 'published' ? 'live' : site.status === 'unpublished' ? 'closed' : 'coming_soon';
    return { ...base, state, document: base.document, draftDocument: undefined };
}

function quoteFor(data: DataTables, lines: Array<{ productId: string; quantity: number }>, deliveryMethod: 'delivery' | 'pickup'): StorefrontQuote {
    const site = data.storefront.site as Site;
    const issues: StorefrontQuote['issues'] = [];
    const quoted = lines
        .map((line) => {
            const product = data.products.find((item) => item.id === line.productId || item.slug === line.productId);
            if (!product || !isVisibleOnline(product)) {
                issues.push({ productId: line.productId, code: 'UNAVAILABLE', safeAction: 'remove' });
                return null;
            }
            const quantity = Math.max(1, Math.floor(Number(line.quantity) || 1));
            if (product.trackStock && !product.allowBackorder && product.stock < quantity)
                issues.push({
                    productId: product.id,
                    code: product.stock > 0 ? 'INSUFFICIENT_STOCK' : 'OUT_OF_STOCK',
                    available: product.stock,
                    safeAction: product.stock > 0 ? 'reduce' : 'remove',
                });
            return {
                ...toStorefrontProduct(product),
                productId: product.id,
                quantity,
                lineSubtotal: Number(product.price) * quantity,
            };
        })
        .filter(Boolean) as StorefrontQuote['lines'];
    const subtotal = quoted.reduce((sum, line) => sum + (line.lineSubtotal || 0), 0);
    const threshold = Number(site.freeDeliveryThreshold || 0);
    const freeDelivery = deliveryMethod === 'delivery' && threshold > 0 && subtotal >= threshold;
    const shippingAmount = deliveryMethod === 'pickup' || freeDelivery ? 0 : Number(site.orderSettings.deliveryFee || 0);
    return {
        lines: quoted,
        issues,
        subtotal,
        taxAmount: 0,
        shippingAmount,
        total: subtotal + shippingAmount,
        currency: 'BDT',
        freeDelivery,
    };
}

const receiptOf = (order: Order & Receipted): StorefrontReceipt => ({
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    subtotal: order.subtotal,
    taxAmount: order.taxAmount,
    shippingAmount: order.shippingAmount,
    total: order.total,
    locale: (order.storefrontLocale as Locale) || 'en',
    confirmationToken: order.confirmationToken,
});

const imageSize = (url: string) =>
    new Promise<{ width: number; height: number }>((resolve) => {
        const image = new Image();
        image.onload = () => resolve({ width: image.naturalWidth || 800, height: image.naturalHeight || 600 });
        image.onerror = () => resolve({ width: 800, height: 600 });
        image.src = url;
    });

export const storefrontService = {
    async getCms(): Promise<StorefrontSite | null> {
        await delay();
        return cmsSite(tables());
    },
    async slugAvailability(slug: string): Promise<{
        slug: string;
        available: boolean;
        reason?: string;
        suggestions?: string[];
    }> {
        await delay(80);
        const clean = slug.trim().toLowerCase();
        const valid = /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(clean);
        const taken = RESERVED.has(clean) || tables().storefront.site.slug === clean;
        return {
            slug: clean,
            available: valid && !taken,
            reason: !valid ? 'Use 3–63 lowercase letters, numbers and hyphens.' : taken ? 'This address is already in use.' : undefined,
            suggestions: taken ? [`${clean}-shop`, `${clean}-bd`, `shop-${clean}`] : undefined,
        };
    },
    async create(slug: string, defaultLocale: Locale = 'en'): Promise<StorefrontSite> {
        await delay();
        return update((db) => {
            Object.assign(db.storefront.site, { slug, defaultLocale, status: 'draft' });
            return cmsSite(db);
        });
    },
    async save(site: StorefrontSite, document: StorefrontDocument): Promise<StorefrontSite> {
        await delay();
        return update((db) => {
            Object.assign(db.storefront.site, {
                enabledLocales: site.enabledLocales,
                defaultLocale: site.defaultLocale,
                themeTokens: site.themeTokens,
                seoSettings: site.seoSettings,
                orderSettings: site.orderSettings,
            });
            const home = homePage(db);
            if (home) {
                home.draftDocument = clone(document);
                home.draftVersion += 1;
                home.updatedAt = nowIso();
                addRevision(db, home, 'manual');
            }
            return cmsSite(db);
        });
    },
    async publish(): Promise<StorefrontSite> {
        await delay();
        return update((db) => {
            const now = nowIso();
            db.storefront.site.status = 'published';
            db.storefront.site.publishedAt = now;
            const home = homePage(db);
            if (home)
                Object.assign(home, {
                    status: 'published',
                    lifecycleStatus: 'published',
                    publishedDocument: clone(home.draftDocument),
                    publishedVersion: home.draftVersion,
                    publishedAt: now,
                });
            return cmsSite(db);
        });
    },
    async updateAiPreference(enabled: boolean): Promise<StorefrontSite> {
        await delay();
        return update((db) => {
            db.storefront.site.aiEnabled = enabled;
            return cmsSite(db);
        });
    },
    async pages(): Promise<StorefrontPage[]> {
        await delay();
        return clone(activePages(tables()).sort((left, right) => Number(right.isHomePage) - Number(left.isHomePage) || left.navigationOrder - right.navigationOrder));
    },
    async page(pageId: string): Promise<StorefrontPage> {
        await delay();
        return clone(findPage(tables(), pageId));
    },
    async createPage(data: { title: string; slug: string; pageType: StorefrontPageType; startMode: 'blank' | 'template' | 'guided'; facts?: Record<string, unknown>; includeInNavigation?: boolean; enabledLocales?: Locale[] }): Promise<StorefrontPage> {
        await delay();
        return update((db) => {
            const slug = data.slug.trim().toLowerCase();
            if (activePages(db).some((page) => page.slug === slug)) fail(409, 'Another page already uses this address');
            const outline = (drafts.outlines as Record<string, SectionType[]>)[data.pageType] || drafts.outlines.custom;
            const document = data.startMode === 'blank' ? documentFrom([], db) : documentFrom(outline as SectionType[], db, data.startMode === 'guided' ? data.facts : undefined);
            const now = nowIso();
            const page: StorefrontPage = {
                id: newId('page'),
                siteId: db.storefront.site.id || 'site',
                title: data.title.trim(),
                slug,
                pageType: data.pageType,
                status: 'draft',
                isHomePage: false,
                includeInNavigation: data.includeInNavigation ?? true,
                navigationLabel: { en: data.title.trim() },
                navigationOrder: activePages(db).length,
                enabledLocales: data.enabledLocales || db.storefront.site.enabledLocales,
                seoSettings: {
                    title: { en: `${data.title.trim()} — ${db.organization.name}` },
                    description: { en: '' },
                },
                draftDocument: document,
                draftVersion: 1,
                updatedAt: now,
                lifecycleStatus: 'draft',
            };
            db.storefront.pages.push(page);
            addRevision(db, page, data.startMode === 'blank' ? 'manual' : 'template');
            return clone(page);
        });
    },
    async updatePage(
        page: StorefrontPage,
        change: Partial<StorefrontPage> & {
            document?: StorefrontDocument;
            createRedirect?: boolean;
            origin?: 'manual' | 'template' | 'ai' | 'restore';
        }
    ): Promise<StorefrontPage> {
        await delay();
        return update((db) => {
            const stored = findPage(db, page.id);
            if (page.draftVersion !== stored.draftVersion) fail(409, 'This page changed in another tab. Reload to see the latest draft.');
            const nextSlug = change.slug?.trim().toLowerCase();
            if (nextSlug && nextSlug !== stored.slug) {
                if (activePages(db).some((item) => item.id !== stored.id && item.slug === nextSlug)) fail(409, 'Another page already uses this address');
                if (stored.status === 'published' && change.createRedirect) {
                    const site = db.storefront.site as Site;
                    site.redirects = { ...(site.redirects || {}), [stored.slug]: nextSlug };
                }
                stored.slug = nextSlug;
            }
            const fields = ['title', 'includeInNavigation', 'navigationLabel', 'navigationOrder', 'enabledLocales', 'seoSettings'] as const;
            for (const field of fields) if (change[field] !== undefined) (stored as unknown as Record<string, unknown>)[field] = clone(change[field]);
            if (change.document) stored.draftDocument = clone(change.document);
            stored.draftVersion += 1;
            stored.updatedAt = nowIso();
            addRevision(db, stored, change.origin || 'manual');
            return clone(stored);
        });
    },
    async duplicatePage(pageId: string, title: string, slug: string): Promise<StorefrontPage> {
        await delay();
        return update((db) => {
            const source = findPage(db, pageId);
            const copy: StorefrontPage = {
                ...clone(source),
                id: newId('page'),
                title,
                slug,
                status: 'draft',
                isHomePage: false,
                includeInNavigation: false,
                navigationLabel: { en: title },
                navigationOrder: activePages(db).length,
                publishedDocument: undefined,
                publishedVersion: undefined,
                publishedAt: undefined,
                draftVersion: 1,
                lifecycleStatus: 'draft',
                updatedAt: nowIso(),
            };
            db.storefront.pages.push(copy);
            addRevision(db, copy, 'manual');
            return clone(copy);
        });
    },
    async publishPage(pageId: string): Promise<StorefrontPage & { review?: StorefrontReviewIssue[] }> {
        await delay(400);
        return update((db) => {
            const page = findPage(db, pageId);
            const review = reviewDocument(page);
            if (review.some((issue) => issue.severity === 'mustFix')) fail(422, 'Fix the required issues before publishing', { issues: review });
            const now = nowIso();
            Object.assign(page, {
                status: 'published',
                lifecycleStatus: 'published',
                publishedDocument: clone(page.draftDocument),
                publishedVersion: page.draftVersion,
                publishedAt: now,
                updatedAt: now,
            });
            if (page.isHomePage) {
                db.storefront.site.status = 'published';
                db.storefront.site.publishedAt = now;
            }
            return { ...clone(page), review };
        });
    },
    async unpublishPage(pageId: string): Promise<StorefrontPage> {
        await delay();
        return update((db) => {
            const page = findPage(db, pageId);
            Object.assign(page, {
                status: 'draft',
                lifecycleStatus: 'unpublished',
                publishedDocument: undefined,
                publishedVersion: undefined,
                updatedAt: nowIso(),
            });
            return clone(page);
        });
    },
    async archivePage(pageId: string): Promise<StorefrontPage> {
        await delay();
        return update((db) => {
            const page = findPage(db, pageId);
            if (page.isHomePage) fail(400, 'The home page cannot be archived');
            Object.assign(page, { status: 'archived', includeInNavigation: false, updatedAt: nowIso() });
            return clone(page);
        });
    },
    async trash(): Promise<StorefrontPage[]> {
        await delay();
        return clone(tables().storefront.pages.filter((page) => page.deletedAt));
    },
    async restorePage(pageId: string, slug?: string): Promise<StorefrontPage> {
        await delay();
        return update((db) => {
            const page = findPage(db, pageId);
            const nextSlug = slug || page.slug;
            if (activePages(db).some((item) => item.slug === nextSlug)) page.slug = `${nextSlug}-${Date.now().toString(36).slice(-4)}`;
            else page.slug = nextSlug;
            Object.assign(page, {
                deletedAt: undefined,
                purgeAfter: undefined,
                status: 'draft',
                lifecycleStatus: 'draft',
                updatedAt: nowIso(),
            });
            return clone(page);
        });
    },
    async deletePage(pageId: string): Promise<StorefrontPage> {
        await delay();
        return update((db) => {
            const page = findPage(db, pageId);
            if (page.isHomePage) fail(400, 'The home page cannot be deleted');
            const now = Date.now();
            Object.assign(page, {
                status: 'archived',
                includeInNavigation: false,
                publishedDocument: undefined,
                deletedAt: new Date(now).toISOString(),
                purgeAfter: new Date(now + 30 * 86_400_000).toISOString(),
            });
            return clone(page);
        });
    },
    async takedown(pageId: string, sectionId: string): Promise<StorefrontPage> {
        await delay();
        return update((db) => {
            const page = findPage(db, pageId);
            for (const document of [page.draftDocument, page.publishedDocument]) {
                const section = document?.sections.find((item) => item.id === sectionId);
                if (section) section.visible = false;
            }
            page.updatedAt = nowIso();
            return clone(page);
        });
    },
    async productsOnline(): Promise<any[]> {
        await delay();
        return clone(
            tables()
                .products.filter((product) => product.status === 'active')
                .map(toStorefrontProduct)
        );
    },
    async bulkProductsOnline(productIds: string[], visible: boolean): Promise<{ updated: number }> {
        await delay();
        return update((db) => {
            let updated = 0;
            for (const product of db.products) {
                if (!productIds.includes(product.id)) continue;
                product.storefrontVisible = visible;
                product.updatedAt = nowIso();
                updated += 1;
            }
            return { updated };
        });
    },
    async setOrdering(enabled: boolean, message?: Partial<Record<Locale, string>>): Promise<StorefrontSite> {
        await delay();
        return update((db) => {
            db.storefront.site.ordering = { enabled, message };
            db.storefront.site.orderingEnabled = enabled;
            return cmsSite(db);
        });
    },
    async unpublishSite(): Promise<StorefrontSite> {
        await delay();
        return update((db) => {
            db.storefront.site.status = 'unpublished';
            return cmsSite(db);
        });
    },
    async revisions(pageId: string): Promise<StorefrontPageRevision[]> {
        await delay();
        return clone((tables().storefront.revisions[pageId] || []).map(({ document: _document, ...revision }) => revision));
    },
    async restoreRevision(page: StorefrontPage, revisionId: string): Promise<StorefrontPage> {
        await delay();
        return update((db) => {
            const stored = findPage(db, page.id);
            const revision = db.storefront.revisions[page.id]?.find((item) => item.id === revisionId);
            if (!revision) fail(404, 'Revision not found');
            stored.draftDocument = clone(revision.document);
            stored.draftVersion += 1;
            stored.updatedAt = nowIso();
            addRevision(db, stored, 'restore');
            return clone(stored);
        });
    },
    async reviewPage(page: StorefrontPage): Promise<{ issues: StorefrontReviewIssue[] }> {
        await delay();
        return { issues: reviewDocument(findPage(tables(), page.id)) };
    },
    async aiOutline(data: { pageType: StorefrontPageType; purpose: string; audience?: string; locale: Locale; tone: string; productIds?: string[]; categoryNames?: string[]; facts?: Record<string, unknown>; useOrganizationProfile?: boolean }): Promise<{
        outline: SectionType[];
        interpretation: string;
        sourceSummary: Record<string, unknown>;
        aiGenerated: boolean;
        fallbackReason?: string;
    }> {
        await delay(700);
        const db = tables();
        const outline = [...((drafts.outlines as Record<string, SectionType[]>)[data.pageType] || drafts.outlines.custom)] as SectionType[];
        if (data.productIds?.length && !outline.includes('productGrid')) outline.splice(1, 0, 'productGrid');
        return {
            outline,
            interpretation: `A ${data.pageType} page that helps visitors ${data.purpose.trim().replace(/\.$/, '').toLowerCase()}${data.audience ? `, written for ${data.audience.trim()}` : ''}.`,
            sourceSummary: {
                purpose: data.purpose,
                ...(data.audience ? { audience: data.audience } : {}),
                ...(data.useOrganizationProfile ? { businessProfile: db.organization.name } : {}),
                ...(data.productIds?.length ? { selectedProducts: data.productIds.length } : {}),
            },
            aiGenerated: false,
        };
    },
    async aiPageDraft(
        data: {
            pageId: string;
            expectedVersion: number;
            outline: SectionType[];
            locale: Locale;
            tone: string;
            productIds?: string[];
            categoryNames?: string[];
            facts?: Record<string, unknown>;
            useOrganizationProfile?: boolean;
        },
        _key: string
    ): Promise<{
        page: StorefrontPage;
        aiGenerated: boolean;
        fallbackReason?: string;
    }> {
        await delay(900);
        return update((db) => {
            const page = findPage(db, data.pageId);
            if (page.draftVersion !== data.expectedVersion) fail(409, 'This page changed while the draft was being written');
            page.draftDocument = documentFrom(data.outline, db, data.facts);
            page.draftVersion += 1;
            page.updatedAt = nowIso();
            addRevision(db, page, 'ai');
            return { page: clone(page), aiGenerated: false };
        });
    },
    async aiFieldSuggestion(data: { pageId: string; expectedVersion: number; sectionId: string; field: string; action: string; currentValue: string; locale: Locale; productIds?: string[]; facts?: Record<string, unknown>; useOrganizationProfile?: boolean }): Promise<StorefrontAiSuggestion> {
        await delay(600);
        const db = tables();
        const value = data.currentValue.trim();
        const short = value.split(/(?<=[.!?।])\s+/)[0]?.slice(0, 90) || value;
        const action = Object.keys(drafts.fieldActions).find((key) => data.action.toLowerCase().includes(key)) || 'improve';
        const template = (drafts.fieldActions as Record<string, string>)[action];
        const suggestion = fillFacts(template.replace('{value}', value).replace('{short}', short), db, data.facts).trim();
        return {
            currentValue: data.currentValue,
            suggestion,
            suggestionId: newId('sug'),
            aiGenerated: false,
            requiresAcceptance: true,
        };
    },
    async aiTranslate(data: { pageId: string; expectedVersion: number; sectionId: string; field: string; currentValue: string; sourceLocale: Locale; targetLocale: Locale; productIds?: string[]; facts?: Record<string, unknown>; useOrganizationProfile?: boolean }): Promise<StorefrontAiSuggestion> {
        await delay(600);
        const db = tables();
        const phrasebook = drafts.phrasebook as Record<string, string>;
        const value = data.currentValue.trim();
        const reverse = Object.fromEntries(Object.entries(phrasebook).map(([en, bn]) => [bn, en]));
        let suggestion = data.targetLocale === 'bn' ? phrasebook[value] : reverse[value];
        if (!suggestion) {
            // Fall back to the translation already written for the same text elsewhere on the site.
            for (const page of db.storefront.pages) {
                for (const section of page.draftDocument.sections) {
                    for (const text of Object.values(section.content)) {
                        if (text && typeof text === 'object' && 'en' in text) {
                            const entry = text as LocalizedText;
                            if (data.targetLocale === 'bn' && entry.en?.trim() === value && entry.bn) suggestion = entry.bn;
                            if (data.targetLocale === 'en' && entry.bn?.trim() === value && entry.en) suggestion = entry.en;
                        }
                    }
                }
            }
        }
        return {
            currentValue: data.currentValue,
            suggestion: suggestion || value,
            suggestionId: newId('sug'),
            aiGenerated: false,
            fallbackReason: suggestion ? undefined : 'No saved translation for this text yet. Edit it before accepting.',
            requiresAcceptance: true,
            sourceLocale: data.sourceLocale,
            targetLocale: data.targetLocale,
        };
    },
    async aiReview(page: StorefrontPage): Promise<{ issues: StorefrontReviewIssue[] }> {
        await delay(500);
        const stored = tables().storefront.pages.find((item) => item.id === page.id);
        return { issues: reviewDocument(stored || page) };
    },
    async suggestionOutcome(_id: string, _outcome: 'accepted' | 'edited' | 'rejected'): Promise<void> {
        await delay(40);
    },
    async assets(): Promise<StorefrontAsset[]> {
        await delay();
        return clone([...tables().storefront.assets].sort((left, right) => left.sortOrder - right.sortOrder));
    },
    /** Images are kept in this browser as data URLs. */
    async upload(file: File, altTextEn: string, altTextBn?: string): Promise<StorefrontAsset> {
        if (!file.type.startsWith('image/')) fail(400, 'Upload an image file (JPG, PNG, WebP or SVG)');
        if (file.size > 1_500_000) fail(413, 'Images must be smaller than 1.5 MB in this demo');
        const url = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('Could not read the file'));
            reader.readAsDataURL(file);
        });
        const { width, height } = await imageSize(url);
        return update((db) => {
            const asset: StorefrontAsset = {
                id: newId('asset'),
                url,
                mimeType: file.type,
                size: file.size,
                width,
                height,
                sortOrder: db.storefront.assets.length,
                altTextEn,
                altTextBn,
            };
            db.storefront.assets.push(asset);
            return clone(asset);
        });
    },
    async updateAsset(asset: StorefrontAsset): Promise<StorefrontAsset> {
        await delay();
        return update((db) => {
            const stored = db.storefront.assets.find((item) => item.id === asset.id);
            if (!stored) fail(404, 'Image not found');
            Object.assign(stored, {
                altTextEn: asset.altTextEn,
                altTextBn: asset.altTextBn,
                sortOrder: asset.sortOrder,
            });
            return clone(stored);
        });
    },
    async deleteAsset(id: string): Promise<void> {
        await delay();
        update((db) => {
            db.storefront.assets = db.storefront.assets.filter((asset) => asset.id !== id);
        });
    },
    async publicSite(slug: string): Promise<StorefrontSite> {
        await delay(60);
        return publicSiteFor(tables(), slug);
    },
    async publicPage(
        slug: string,
        pageSlug: string
    ): Promise<{
        slug: string;
        title: string;
        document: StorefrontDocument;
        seoSettings: StorefrontSite['seoSettings'];
        enabledLocales: Locale[];
        redirectTo?: string;
    }> {
        await delay(60);
        const db = tables();
        publicSiteFor(db, slug);
        const redirect = (db.storefront.site as Site).redirects?.[pageSlug];
        if (redirect)
            return {
                slug: pageSlug,
                title: '',
                document: undefined as unknown as StorefrontDocument,
                seoSettings: db.storefront.site.seoSettings,
                enabledLocales: [],
                redirectTo: `pages/${redirect}`,
            };
        const page = activePages(db).find((item) => item.slug === pageSlug && item.status === 'published' && item.publishedDocument);
        if (!page) fail(404, 'Page not found');
        return clone({
            slug: page.slug,
            title: page.title,
            document: page.publishedDocument!,
            seoSettings: page.seoSettings,
            enabledLocales: page.enabledLocales,
        });
    },
    async categories(slug: string): Promise<string[]> {
        await delay(60);
        const db = tables();
        publicSiteFor(db, slug);
        return [...new Set(db.products.filter(isVisibleOnline).map((product) => product.category))];
    },
    async products(
        slug: string,
        params: Record<string, string | number | undefined> = {}
    ): Promise<{
        data: StorefrontProduct[];
        total: number;
        page: number;
        totalPages: number;
    }> {
        await delay(80);
        const db = tables();
        publicSiteFor(db, slug);
        const search = String(params.search || '')
            .trim()
            .toLowerCase();
        const rows = db.products
            .filter(isVisibleOnline)
            .filter((product) => !params.category || product.category === params.category)
            .filter((product) => !search || [product.name, product.nameBn, product.category, product.brand].some((value) => value?.toLowerCase().includes(search)))
            .map(toStorefrontProduct)
            .sort((left, right) => {
                if (params.sort === 'name') return left.name.localeCompare(right.name);
                if (params.sort === 'priceAsc') return left.price - right.price;
                if (params.sort === 'priceDesc') return right.price - left.price;
                return String(right.createdAt).localeCompare(String(left.createdAt));
            });
        const page = paginate(rows, params.page, params.limit, 24);
        return {
            data: clone(page.rows),
            total: page.total,
            page: page.page,
            totalPages: page.totalPages,
        };
    },
    async product(slug: string, productSlug: string): Promise<StorefrontProduct> {
        await delay(60);
        const db = tables();
        publicSiteFor(db, slug);
        const product = db.products.find((item) => (item.slug === productSlug || item.id === productSlug) && isVisibleOnline(item));
        if (!product) fail(404, 'Product not found');
        return clone(toStorefrontProduct(product));
    },
    async quote(slug: string, lines: Array<{ productId: string; quantity: number }>, deliveryMethod: 'delivery' | 'pickup' = 'delivery'): Promise<StorefrontQuote> {
        await delay(120);
        const db = tables();
        publicSiteFor(db, slug);
        return quoteFor(db, lines, deliveryMethod);
    },
    /** Cash-on-delivery checkout: creates a storefront order in the shop's order queue. */
    async order(slug: string, data: unknown, _idempotencyKey: string): Promise<StorefrontReceipt> {
        await delay(500);
        const input = data as {
            customerName?: string;
            customerPhone?: string;
            customerEmail?: string;
            shippingAddress?: string;
            shippingCity?: string;
            notes?: string;
            website?: string;
            deliveryMethod?: 'delivery' | 'pickup';
            expectedTotal?: number;
            locale?: Locale;
            items?: Array<{ productId: string; quantity: number }>;
        };
        return update((db) => {
            const site = publicSiteFor(db, slug);
            if (site.ordering?.enabled === false) fail(409, 'Ordering is paused right now');
            if (input.website) fail(400, 'Could not place your order');
            if (!input.customerName?.trim() || !input.customerPhone?.trim()) fail(400, 'Name and phone are required');
            const deliveryMethod = input.deliveryMethod || 'delivery';
            if (deliveryMethod === 'delivery' && !input.shippingAddress?.trim()) fail(400, 'Delivery address is required');
            const quote = quoteFor(db, input.items || [], deliveryMethod);
            if (!quote.lines.length) fail(400, 'Your cart is empty');
            if (quote.issues.length)
                fail(409, 'Some items are no longer available', {
                    code: 'STOCK_CHANGED',
                    details: { quote },
                });
            if (input.expectedTotal !== undefined && Number(input.expectedTotal) !== quote.total)
                fail(409, 'Prices changed — please review and place the order again.', {
                    code: 'PRICE_CHANGED',
                    details: { quote },
                });
            const order = insertOrder(db, {
                source: 'storefront',
                customerName: input.customerName.trim(),
                customerPhone: input.customerPhone.trim(),
                customerEmail: input.customerEmail?.trim() || undefined,
                shippingAddress: deliveryMethod === 'pickup' ? 'Store pickup' : input.shippingAddress?.trim(),
                shippingCity: input.shippingCity?.trim() || 'Dhaka',
                shippingCountry: 'Bangladesh',
                notes: [deliveryMethod === 'pickup' ? 'Customer will collect from the shop' : '', input.notes?.trim()].filter(Boolean).join(' · ') || undefined,
                items: quote.lines.map((line) => ({
                    productId: line.productId,
                    productName: line.name,
                    productSku: db.products.find((product) => product.id === line.productId)?.sku || undefined,
                    unitPrice: line.price,
                    quantity: line.quantity,
                    discountAmount: 0,
                    total: line.lineSubtotal || line.price * line.quantity,
                })),
                subtotal: quote.subtotal,
                taxAmount: 0,
                shippingAmount: quote.shippingAmount,
                total: quote.total,
                status: 'pending',
                paymentStatus: 'pending',
                paymentMethod: 'cod',
                storefrontLocale: input.locale || 'en',
                ownerSeenAt: null,
            }) as Order & Receipted;
            order.confirmationToken = newId('conf');
            return receiptOf(order);
        });
    },
    async confirmation(slug: string, token: string): Promise<StorefrontReceipt> {
        await delay(80);
        const db = tables();
        publicSiteFor(db, slug);
        const order = db.orders.find((item) => (item as Order & Receipted).confirmationToken === token);
        if (!order) fail(404, 'Confirmation not found');
        return receiptOf(order);
    },
    async lookupOrder(slug: string, orderNumber: string, phone: string): Promise<StorefrontReceipt> {
        await delay(200);
        const db = tables();
        publicSiteFor(db, slug);
        const digits = (value?: string) => (value || '').replace(/\D/g, '').slice(-10);
        const order = db.orders.find((item) => item.orderNumber.toLowerCase() === orderNumber.trim().toLowerCase() && digits(item.customerPhone) === digits(phone));
        if (!order) fail(404, 'We could not find an order with those details.');
        return receiptOf(order);
    },
};
