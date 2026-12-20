// Turns Polar's catalog into what the pages show: titles, taglines, prices with the best
// discount code applied, and the checkout link for each product.

import { marked } from 'marked';
import { entryOf, titleFromName, type Section } from './catalog';
import { absolute } from './paths';
import { catalog, type Benefit, type CheckoutLink, type Discount, type Interval, type Product } from './polar';

export interface Offer {
    code: string;
    /** "10% off" or "$20 off". */
    label: string;
    endsAt: string | null;
}

/** One way to pay: a one-time price, or a subscription's price for each billing period. */
export interface Plan {
    /** "month" or "year" for a subscription; null for a one-time payment. */
    interval: Interval | null;
    /** In cents; null for "pay what you want". */
    price: number | null;
    /** The price with the item's `offer` applied. */
    salePrice: number | null;
}

export interface Item {
    id: string;
    /** The add-on's id, as the `unit3d` command knows it; null for what the kit doesn't manage. */
    addon: string | null;
    /** Its latest release on Polar, such as "1.2.0". */
    version: string | null;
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
    /** An app for members' computers (macOS, Windows and Linux), not a server installer. */
    app: boolean;
    /** The description's first line, bold in Polar. */
    tagline: string;
    /** The rest of the description, as HTML. */
    body: string;
    cover: string | null;
    /** In cents; null for "pay what you want". The first plan's, for a subscription. */
    price: number | null;
    /** The price with `offer` applied. */
    salePrice: number | null;
    /** Every plan, cheapest billing period first: one for a one-time product. */
    plans: Plan[];
    /** True when the plans are subscriptions. */
    subscription: boolean;
    /** A subscription's free trial, such as "1-week". */
    trial: string | null;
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
 * The checkout link of the product and its plans, holding exactly those products. Anything wrong
 * with it goes into `problems`, so one build lists everything to fix in Polar at once.
 */
function checkoutLink(group: Product[], links: CheckoutLink[], problems: string[]): CheckoutLink | undefined {
    const product = group[0]!;
    const ids = new Set(group.map((p) => p.id));
    const link = links
        .filter((l) => l.products.length === ids.size && l.products.every((p) => ids.has(p.id)))
        .sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
    if (!link) {
        const holding = group.length === 1
            ? 'only this product'
            : `only these products (${group.map((p) => p.name).join(', ')})`;
        problems.push(
            `"${product.name}" has no checkout link of its own. Create one in Polar (Products > Checkout ` +
                `Links) with ${holding}, or set coming_soon in its product.toml and run unit3d-kit polar sync.`,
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

const PERIOD_ORDER: Record<Interval, number> = { day: 0, week: 1, month: 2, year: 3 };

function fixedPrice(product: Product): number | null {
    return product.prices.find((p) => !p.is_archived && p.amount_type === 'fixed')?.price_amount ?? null;
}

/** "1-week" or "14-day", for "1-week free trial". */
function trialOf(product: Product): string | null {
    if (!product.recurring_interval || !product.trial_interval) return null;
    return `${product.trial_interval_count ?? 1}-${product.trial_interval}`;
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

    // A product listed as another's plan is shown with that product, not on its own.
    const byName = new Map(products.map((p) => [p.name, p]));
    const entries = new Map(products.map((p) => [p.name, entryOf(p.name, p.metadata)]));
    const planOf = new Set([...entries.values()].flatMap((entry) => entry.plans ?? []));
    for (const [name, entry] of entries) {
        for (const plan of entry.plans ?? []) {
            if (!byName.has(plan)) {
                problems.push(`"${name}" lists the plan "${plan}" in its product.toml, but Polar has no such product.`);
            }
        }
    }

    const items = products.filter((p) => !planOf.has(p.name)).map((product): Item => {
        const entry = entries.get(product.name)!;
        const comingSoon = entry.comingSoon ?? false;
        const group = [product, ...(entry.plans ?? []).flatMap((name) => byName.get(name) ?? [])].sort(
            (a, b) =>
                (a.recurring_interval ? PERIOD_ORDER[a.recurring_interval] : -1) -
                (b.recurring_interval ? PERIOD_ORDER[b.recurring_interval] : -1),
        );
        const price = fixedPrice(group[0]!);
        const { tagline, rest } = split(product.description ?? '');

        let best: Discount | undefined;
        let checkoutUrl: string | null = null;
        let plainCheckoutUrl: string | null = null;
        const link = comingSoon ? undefined : checkoutLink(group, links, problems);
        if (link) {
            best = price === null || !link.allow_discount_codes
                ? undefined
                : active
                    .filter((d) => appliesTo(d, group[0]!))
                    .sort((a, b) => discounted(price, a) - discounted(price, b))[0];
            const url = new URL(link.url);
            plainCheckoutUrl = url.toString();
            if (best) url.searchParams.set('discount_code', best.code!);
            checkoutUrl = url.toString();
        }
        const offer: Offer | null = best ? { code: best.code!, label: offerLabel(best), endsAt: best.ends_at } : null;
        const plans = group.map((p): Plan => {
            const amount = fixedPrice(p);
            return {
                interval: p.recurring_interval,
                price: amount,
                salePrice: amount !== null && best && appliesTo(best, p) ? discounted(amount, best) : amount,
            };
        });

        return {
            id: product.id,
            addon: entry.id ?? null,
            version: entry.version ?? null,
            name: product.name,
            slug: slugOf(product.name),
            title: entry.title ?? titleFromName(product.name),
            section: entry.section ?? 'products',
            order: entry.order ?? 100,
            accent: entry.accent ?? DEFAULT_ACCENT,
            comingSoon,
            forumPost: entry.forumPost ?? false,
            command: product.name.replace(/-installer$/, '-install'),
            app: entry.app ?? false,
            tagline,
            body: rest ? (marked.parse(rest, { async: false }) as string) : '',
            cover: product.medias[0]?.public_url ?? null,
            price,
            salePrice: plans[0]!.salePrice,
            plans,
            subscription: group[0]!.recurring_interval !== null,
            trial: trialOf(group[0]!),
            offer,
            benefits: [...new Set(group.flatMap((p) => p.benefits.map((b) => b.type)))],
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
