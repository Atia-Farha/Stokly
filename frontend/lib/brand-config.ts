/**
 * Brand configuration utility
 * Central place for product name and marketing copy.
 */

export const brandConfig = {
    name: 'Stokly',
    description: 'Business operating system for growing shops',
    tagline: 'POS, inventory, orders and a bilingual storefront in one place',
    shortDescription: 'Commerce, clearly run',
    websiteUrl: '/',
    fullDescription: 'Stokly brings point of sale, inventory, orders, staff and a hosted English/Bangla storefront into one workspace for small businesses.',
    copyright: `© ${new Date().getFullYear()} Stokly. All rights reserved.`,
} as const;

export const getBrandName = () => brandConfig.name;
export const getBrandDescription = () => brandConfig.description;
export const getBrandTagline = () => brandConfig.tagline;
export const getBrandShortDescription = () => brandConfig.shortDescription;
export const getBrandFullDescription = () => brandConfig.fullDescription;
export const getBrandCopyright = () => brandConfig.copyright;
