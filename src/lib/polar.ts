// Everything the site sells comes from Polar, read once per build:
// - products, prices, descriptions and pictures from the public customer-portal endpoint;
// - checkout links and discount codes with POLAR_ACCESS_TOKEN (read-only), which never
//   leaves the build.

const API = 'https://api.polar.sh/v1';
const ORGANIZATION = 'HDInnovations';

export interface Media {
    public_url: string;
    name: string;
    mime_type: string;
}

export type Interval = 'day' | 'week' | 'month' | 'year';

export interface Price {
    amount_type: 'fixed' | 'custom' | 'free' | 'seat_based' | 'metered_unit';
    price_amount?: number;
    price_currency: string;
    is_archived: boolean;
}

export interface Benefit {
    type: 'license_keys' | 'downloadables' | 'discord' | 'github_repository' | 'custom' | 'meter_credit';
    description: string;
}

export interface Product {
    id: string;
    name: string;
    description: string | null;
    is_archived: boolean;
    visibility: string;
    /** A subscription's billing period; null for a one-time purchase. */
    recurring_interval: Interval | null;
    /** A subscription's free trial, such as 1 week. */
    trial_interval: Interval | null;
    trial_interval_count: number | null;
    prices: Price[];
    benefits: Benefit[];
    medias: Media[];
    /** What the site needs to know about it, from its product.toml (unit3d-kit polar sync). */
    metadata: Record<string, string | number | boolean>;
}

export interface Organization {
    id: string;
    name: string;
    slug: string;
    avatar_url: string | null;
    email: string | null;
}

export interface CheckoutLink {
    id: string;
    url: string;
    label: string | null;
    allow_discount_codes: boolean;
    /** Where Polar sends the buyer after paying. */
    success_url: string | null;
    created_at: string;
    products: { id: string }[];
}

export interface Discount {
    id: string;
    name: string;
    code: string | null;
    type: 'percentage' | 'fixed';
    basis_points?: number;
    amounts?: Record<string, number>;
    starts_at: string | null;
    ends_at: string | null;
    max_redemptions: number | null;
    redemptions_count: number;
    products: { id: string }[];
}

export interface Catalog {
    organization: Organization;
    products: Product[];
    links: CheckoutLink[];
    discounts: Discount[];
}

async function get<T>(url: string, token?: string): Promise<T> {
    const response = await fetch(url, {
        headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    if (!response.ok) {
        throw new Error(`Polar answered ${response.status} for ${url}: ${(await response.text()).slice(0, 300)}`);
    }
    return (await response.json()) as T;
}

async function all<T>(path: string, token: string): Promise<T[]> {
    const items: T[] = [];
    for (let page = 1; ; page++) {
        const result = await get<{ items: T[]; pagination: { max_page: number } }>(
            `${API}${path}?limit=100&page=${page}`,
            token,
        );
        items.push(...result.items);
        if (page >= result.pagination.max_page) return items;
    }
}

let cached: Promise<Catalog> | undefined;

/** The whole catalog, fetched once per build and shared by every page. */
export function catalog(): Promise<Catalog> {
    cached ??= load();
    return cached;
}

async function load(): Promise<Catalog> {
    const token = import.meta.env.POLAR_ACCESS_TOKEN ?? process.env.POLAR_ACCESS_TOKEN;
    if (!token) {
        throw new Error(
            'POLAR_ACCESS_TOKEN is not set. Put a read-only Polar organization token in .env ' +
                '(see .env.example), or in the repository secret of the same name for GitHub Actions.',
        );
    }
    const [storefront, metadata, links, discounts] = await Promise.all([
        get<{ organization: Organization; products: Omit<Product, 'metadata'>[] }>(
            `${API}/customer-portal/organizations/${ORGANIZATION}`,
        ),
        // The storefront leaves out each product's metadata.
        all<Pick<Product, 'id' | 'metadata'>>('/products/', token),
        all<CheckoutLink>('/checkout-links/', token),
        all<Discount>('/discounts/', token),
    ]);
    const metadataOf = new Map(metadata.map((p) => [p.id, p.metadata]));
    return {
        organization: storefront.organization,
        products: storefront.products
            .filter((p) => !p.is_archived)
            .map((p) => ({ ...p, metadata: metadataOf.get(p.id) ?? {} })),
        links,
        discounts,
    };
}
