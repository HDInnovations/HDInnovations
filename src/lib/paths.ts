// The site lives under /HDInnovations/ on GitHub Pages; every link goes through here.

const BASE = import.meta.env.BASE_URL.replace(/\/?$/, '/');

/** "products/x/" becomes "/HDInnovations/products/x/"; "#faq" becomes "/HDInnovations/#faq". */
export function href(path = ''): string {
    return BASE + path.replace(/^\//, '');
}

/** The full address of a page, for links that leave the site (such as Polar's success URL). */
export function absolute(path = ''): string {
    return new URL(href(path), import.meta.env.SITE).toString();
}

export const CONTACT = {
    email: 'hdinnovations@protonmail.com',
    discord: 'HDVinnie',
    github: 'https://github.com/HDInnovations',
} as const;
