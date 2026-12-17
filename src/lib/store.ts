// Turns Polar's catalog into what the pages show: titles, taglines, prices with the best
// discount code applied, and the checkout link for each product.

import { marked } from 'marked';
import { CATALOG, titleFromName, type Section } from './catalog';
import { absolute } from './paths';
import { catalog, type Benefit, type CheckoutLink, type Discount, type Product } from './polar';

export interface Offer {
    code: string;
    /** "10% off" or "$20 off". */
    label: string;
    endsAt: string | null;
}

export interface Item {
    id: string;
    /** The product's name in Polar, also its address on the site. */
    name: string;
    slug: string;
    title: string;
    section: Section;
    order: number;
    accent: string;
    comingSoon: boolean;
    forumPost: boolean;
    /** The program in the download: "unit3d-rss-installer" ships "unit3d-rss-install". */
    command: string;
    /** The description's first line, bold in Polar. */
    tagline: string;
    /** The rest of the description, as HTML. */
    body: string;
    cover: string | null;
    /** In cents; null for "pay what you want". */
    price: number | null;
    /** The price with `offer` applied. */
    salePrice: number | null;
    offer: Offer | null;
    benefits: Benefit['type'][];
    /** Polar's checkout, with the offer's code applied. Null while coming soon. */
    checkoutUrl: string | null;
    /** The same checkout without the code, for once the offer ends. */
    plainCheckoutUrl: string | null;
}

export interface Store {
    organization: { name: string; email: string | null; avatar: string | null; portal: string };
    items: Item[];
    /** The offer shown in the site's banner: the biggest active code, if any. */
    promotion: (Offer & { scope: string }) | null;
}

const DEFAULT_ACCENT = '#7c6cf0';

function isActive(discount: Discount, now: number): boolean {
    if (!discount.code) return false;
    if (discount.starts_at && Date.parse(discount.starts_at) > now) return false;
    if (discount.ends_at && Date.parse(discount.ends_at) <= now) return false;
    if (discount.max_redemptions !== null && discount.redemptions_count >= discount.max_redemptions) return false;
    return true;
}

function appliesTo(discount: Discount, product: Product): boolean {
    return discount.products.length === 0 || discount.products.some((p) => p.id === product.id);
}

function discounted(price: number, discount: Discount): number {
    if (discount.type === 'percentage') {
        return Math.round(price * (1 - (discount.basis_points ?? 0) / 10000));
    }
    return Math.max(0, price - (discount.amounts?.usd ?? 0));
}

function offerLabel(discount: Discount): string {
    if (discount.type === 'percentage') return `${(discount.basis_points ?? 0) / 100}% off`;
    return `${money(discount.amounts?.usd ?? 0)} off`;
}

export function money(cents: number): string {
    const dollars = cents / 100;
    return `$${Number.isInteger(dollars) ? dollars : dollars.toFixed(2)}`;
}

/** Splits Polar's description into its bold first line and the rest. */
function split(description: string): { tagline: string; rest: string } {
    const text = description.trim();
    const bold = /^\*\*(.+?)\*\*\s*(?:\n|$)/.exec(text);
    if (bold) return { tagline: bold[1]!.trim(), rest: text.slice(bold[0].length).trim() };
    const [first = '', ...others] = text.split(/\n\s*\n/);
    return { tagline: first.trim(), rest: others.join('\n\n').trim() };
}

/** The page Polar sends a buyer to after paying for a product. */
export function thanksPath(slug: string): string {
    return `thanks/${slug}/`;
}

/**
 * The product's own checkout link. Anything wrong with it goes into `problems`, so one build
 * lists everything to fix in Polar at once.
 */
function checkoutLink(product: Product, links: CheckoutLink[], problems: string[]): CheckoutLink | undefined {
    const link = links
        .filter((l) => l.products.length === 1 && l.products[0]!.id === product.id)
        .sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
    if (!link) {
        problems.push(
            `"${product.name}" has no checkout link of its own. Create one in Polar (Products > Checkout ` +
                'Links) with only this product, or mark it comingSoon in src/lib/catalog.ts.',
        );
        return undefined;
    }
    // Polar's checkout (embedded or not) sends the buyer here once they have paid.
    const thanks = absolute(thanksPath(slugOf(product.name)));
    if (link.success_url?.replace(/[?#].*$/, '') !== thanks) {
        problems.push(
            `"${product.name}": set the Success URL of ${link.url} to ${thanks} ` +
                `(it is ${link.success_url ?? 'empty'}).`,
        );
    }
    return link;
}

function slugOf(name: string): string {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

let cached: Promise<Store> | undefined;

export function store(): Promise<Store> {
    cached ??= build();
    return cached;
}

async function build(): Promise<Store> {
    const { organization, products, links, discounts } = await catalog();
    const now = Date.now();
    const active = discounts.filter((d) => isActive(d, now));
    const problems: string[] = [];

    const items = products.map((product): Item => {
        const entry = CATALOG[product.name] ?? {};
        const comingSoon = entry.comingSoon ?? false;
        const fixed = product.prices.find((p) => !p.is_archived && p.amount_type === 'fixed');
        const price = fixed?.price_amount ?? null;
        const { tagline, rest } = split(product.description ?? '');

        let offer: Offer | null = null;
        let salePrice = price;
        let checkoutUrl: string | null = null;
        let plainCheckoutUrl: string | null = null;
        const link = comingSoon ? undefined : checkoutLink(product, links, problems);
        if (link) {
            const best = price === null || !link.allow_discount_codes
                ? undefined
                : active
                    .filter((d) => appliesTo(d, product))
                    .sort((a, b) => discounted(price, a) - discounted(price, b))[0];
            const url = new URL(link.url);
            plainCheckoutUrl = url.toString();
            if (best && price !== null) {
                offer = { code: best.code!, label: offerLabel(best), endsAt: best.ends_at };
                salePrice = discounted(price, best);
                url.searchParams.set('discount_code', best.code!);
            }
            checkoutUrl = url.toString();
        }

        return {
            id: product.id,
            name: product.name,
            slug: slugOf(product.name),
            title: entry.title ?? titleFromName(product.name),
            section: entry.section ?? 'products',
            order: entry.order ?? 100,
            accent: entry.accent ?? DEFAULT_ACCENT,
            comingSoon,
            forumPost: entry.forumPost ?? false,
            command: product.name.replace(/-installer$/, '-install'),
            tagline,
            body: rest ? (marked.parse(rest, { async: false }) as string) : '',
            cover: product.medias[0]?.public_url ?? null,
            price,
            salePrice,
            offer,
            benefits: product.benefits.map((b) => b.type),
            checkoutUrl,
            plainCheckoutUrl,
        };
    });
    if (problems.length > 0) {
        throw new Error(`Fix these checkout links in Polar:\n- ${problems.join('\n- ')}`);
    }
    items.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));

    const offer = (d: Discount): Offer => ({ code: d.code!, label: offerLabel(d), endsAt: d.ends_at });
    // What the banner says the code covers, leaving out what isn't for sale yet.
    const forSale = items.filter((item) => !item.comingSoon && item.price !== null);
    const scope = (covered: Product[]): string => {
        const names = new Set(covered.map((p) => p.name));
        const hit = forSale.filter((item) => names.has(item.name));
        if (hit.length === forSale.length) return 'everything';
        const installers = forSale.filter((item) => item.section === 'products');
        if (hit.length === installers.length && hit.every((item) => item.section === 'products')) return 'every installer';
        return hit.map((item) => item.title).join(', ');
    };

    // The banner shows the code that saves the most on the products it covers.
    const banner = active
        .map((d) => ({
            d,
            covered: products.filter(
                (p) => appliesTo(d, p) && forSale.some((item) => item.id === p.id && item.checkoutUrl),
            ),
        }))
        .filter(({ covered }) => covered.length > 0)
        .sort((a, b) => {
            const pa = a.d.type === 'percentage' ? (a.d.basis_points ?? 0) : 0;
            const pb = b.d.type === 'percentage' ? (b.d.basis_points ?? 0) : 0;
            return pb - pa;
        })[0];
    const promotion = banner ? { ...offer(banner.d), scope: scope(banner.covered) } : null;

    return {
        organization: {
            name: organization.name,
            email: organization.email,
            avatar: organization.avatar_url,
            portal: `https://polar.sh/${organization.slug}/portal`,
        },
        items,
        promotion,
    };
}

export function bySection(items: Item[], section: Section): Item[] {
    return items.filter((item) => item.section === section);
}
