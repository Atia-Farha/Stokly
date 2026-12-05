import captions from '@/DemoData/ai/social-captions.json';
import { delay, fail } from './data/query';
import { tables } from './data/store';
export type SocialPlatform = 'facebook' | 'instagram' | 'linkedin' | 'x';
export type SocialGoal = 'product' | 'promotion' | 'awareness' | 'educational' | 'seasonal';
export type SocialTone = 'friendly' | 'professional' | 'premium' | 'urgent' | 'playful';
export type SocialLanguage = 'english' | 'bangla';
export type SocialAspectRatio = '1:1' | '4:5' | '9:16' | '16:9';

export interface GenerateSocialContentData {
    platform: SocialPlatform;
    goal: SocialGoal;
    topic: string;
    offer?: string;
    audience?: string;
    visualDirection?: string;
    tone: SocialTone;
    language: SocialLanguage;
    aspectRatio: SocialAspectRatio;
    generateImage: boolean;
}

export interface GeneratedSocialContent {
    headline: string;
    caption: string;
    callToAction: string;
    hashtags: string[];
    imagePrompt: string;
    platform: SocialPlatform;
    aspectRatio: SocialAspectRatio;
    image?: {
        data: string;
        mimeType: string;
    };
    imageError?: string;
}

type Language = 'english' | 'bangla';

const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');

const escapeXml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const SIZES: Record<SocialAspectRatio, [number, number]> = {
    '1:1': [1080, 1080],
    '4:5': [1080, 1350],
    '9:16': [1080, 1920],
    '16:9': [1920, 1080],
};

/** A simple branded poster, drawn locally as SVG. */
function poster(headline: string, offer: string | undefined, shop: string, aspectRatio: SocialAspectRatio) {
    const [width, height] = SIZES[aspectRatio];
    const words = headline.split(/\s+/);
    const lines: string[] = [];
    for (const word of words) {
        const last = lines.at(-1);
        if (last && `${last} ${word}`.length <= 18) lines[lines.length - 1] = `${last} ${word}`;
        else lines.push(word);
    }
    const size = Math.round(width / 11);
    const top = height * 0.32;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0f766e"/><stop offset="1" stop-color="#134e4a"/></linearGradient></defs>
<rect width="100%" height="100%" fill="url(#g)"/>
<circle cx="${width * 0.85}" cy="${height * 0.12}" r="${width * 0.32}" fill="#f59e0b" opacity=".35"/>
<circle cx="${width * 0.1}" cy="${height * 0.92}" r="${width * 0.28}" fill="#fef3c7" opacity=".12"/>
${lines.map((line, index) => `<text x="${width * 0.08}" y="${top + index * size * 1.15}" font-family="Manrope, 'Noto Sans Bengali', Arial, sans-serif" font-size="${size}" font-weight="800" fill="#fff">${escapeXml(line)}</text>`).join('')}
${offer ? `<rect x="${width * 0.08}" y="${top + lines.length * size * 1.15}" rx="${size * 0.35}" width="${Math.min(width * 0.84, offer.length * size * 0.55 + size)}" height="${size * 1.1}" fill="#f59e0b"/><text x="${width * 0.08 + size * 0.5}" y="${top + lines.length * size * 1.15 + size * 0.78}" font-family="Manrope, Arial, sans-serif" font-size="${size * 0.6}" font-weight="800" fill="#451a03">${escapeXml(offer)}</text>` : ''}
<text x="${width * 0.08}" y="${height * 0.92}" font-family="Manrope, Arial, sans-serif" font-size="${size * 0.55}" font-weight="700" fill="#fef3c7">${escapeXml(shop)}</text>
</svg>`;
    const bytes = new TextEncoder().encode(svg);
    let binary = '';
    bytes.forEach((byte) => {
        binary += String.fromCharCode(byte);
    });
    return { data: btoa(binary), mimeType: 'image/svg+xml' };
}

class SocialContentService {
    /** Builds a post from the bundled caption templates and the shop's details. */
    async generate(data: GenerateSocialContentData): Promise<GeneratedSocialContent> {
        await delay(900);
        if (!data.topic?.trim()) fail(400, 'Describe what the post is about');
        const organization = tables().organization;
        const language: Language = data.language;
        const values = {
            topic: data.topic.trim(),
            offer: data.offer?.trim() || (language === 'bangla' ? 'বিশেষ অফার' : 'Special offer'),
            shop: language === 'bangla' && organization.name === 'Shapla Mart' ? 'শাপলা মার্ট' : organization.name,
            phone: organization.phone || '',
            offerLine: data.offer?.trim() ? (language === 'bangla' ? ` — ${data.offer.trim()}` : ` — ${data.offer.trim()}`) : '',
        };
        const headline = fill(captions.headlines[data.goal][language], values);
        const body = fill(captions.bodies[language][data.tone], values);
        const audience = data.audience?.trim() ? (language === 'bangla' ? `\n\n${data.audience.trim()}-এর জন্য।` : `\n\nPerfect for ${data.audience.trim()}.`) : '';
        const tagFor = (value: string) => value.replace(/[^\p{L}\p{N}]+/gu, '');
        const hashtags = [...captions.hashtags.base, ...captions.hashtags[data.platform], tagFor(data.topic).slice(0, 24)]
            .filter(Boolean)
            .slice(0, data.platform === 'x' ? 4 : 8)
            .map((tag) => `#${tag}`);
        const result: GeneratedSocialContent = {
            headline,
            caption: `${body}${audience}`,
            callToAction: fill(captions.callToAction[language], values),
            hashtags,
            imagePrompt: `${data.visualDirection?.trim() || 'Bright, friendly product photo'} of ${data.topic.trim()} for ${organization.name}, ${data.aspectRatio} ${data.platform} post, clean background, warm light.`,
            platform: data.platform,
            aspectRatio: data.aspectRatio,
        };
        if (data.generateImage) result.image = poster(headline, data.offer?.trim(), organization.name, data.aspectRatio);
        return result;
    }
}

export const socialContentService = new SocialContentService();
