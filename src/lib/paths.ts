// The site lives under /HDInnovations/ on GitHub Pages; every link goes through here.

const BASE = import.meta.env.BASE_URL.replace(/\/?$/, '/');

/** "products/x/" becomes "/HDInnovations/products/x/"; "#faq" becomes "/HDInnovations/#faq". */
export function href(path = ''): string {
    return BASE + path.replace(/^\//, '');
}

export const CONTACT = {
    email: 'hdinnovations@protonmail.com',
    discord: 'HDVinnie',
    github: 'https://github.com/HDInnovations',
} as const;
