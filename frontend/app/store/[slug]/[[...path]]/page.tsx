import type { Metadata } from 'next';
import { Suspense } from 'react';
import { StorefrontPage } from '@/components/storefront/storefront-page';
import { loadStorefront } from '@/lib/storefront-routing';
import { localize } from '@/lib/storefront-types';

type Props = {
    params: Promise<{ slug: string; path?: string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { slug, path = [] } = await params;
    const result = await loadStorefront(slug, path);
    if (result.kind !== 'ok') return { title: 'Store unavailable', robots: { index: false, follow: false } };
    const { site, locale, product, customPage } = result.view;
    const seo = customPage?.seoSettings || site.seoSettings;
    const title = product ? (locale === 'bn' && product.nameBn) || product.name : localize(seo.title, locale) || customPage?.title || site.name || site.slug;
    const description = product ? (locale === 'bn' && product.descriptionBn) || product.description : localize(seo.description, locale);
    return {
        title,
        description,
        openGraph: { title, description, images: seo.socialImageUrl ? [seo.socialImageUrl] : [] },
    };
}

export default async function StorePage({ params }: Props) {
    const { slug, path = [] } = await params;
    return (
        <Suspense>
            <StorefrontPage slug={slug} path={path} />
        </Suspense>
    );
}
