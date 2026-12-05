import { storefrontService } from '@/lib/storefront-service';

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    const closed = new Response('User-agent: *\nDisallow: /\n', {
        headers: { 'content-type': 'text/plain' },
    });
    try {
        const site = await storefrontService.publicSite(slug);
        if (site.state !== 'live') return closed;
        const origin = new URL(request.url).origin;
        return new Response(`User-agent: *\nAllow: /store/${slug}\nSitemap: ${origin}/store/${slug}/sitemap.xml\n`, {
            headers: {
                'content-type': 'text/plain',
                'cache-control': 'public, max-age=60',
            },
        });
    } catch {
        return closed;
    }
}
