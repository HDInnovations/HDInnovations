// Where the site shows a product, in what order, under which title and colour. For the add-ons
// that comes from their Polar metadata, which `unit3d-kit polar sync` writes from each one's
// product.toml (and a release adds its version to). Products the kit doesn't manage are listed in
// OTHERS. A product in neither still appears, under Products, titled from its name.

export type Section = 'products' | 'donate';

export interface Entry {
    /** The title on the site. Polar keeps its own name. */
    title?: string;
    section?: Section;
    /** Lower comes first. */
    order?: number;
    /** The product's colour, as on its cover. */
    accent?: string;
    /** Shown, but not for sale yet. */
    comingSoon?: boolean;
    /** The download includes about.txt, a forum post announcing it to the site's members. */
    forumPost?: boolean;
    /**
     * Other Polar products sold as plans of this one, such as its yearly subscription. They share
     * its card and page, and one checkout link holds all of them.
     */
    plans?: string[];
    /** The add-on's id, as the `unit3d` command knows it: "rss". */
    id?: string;
    /** Its latest release on Polar: "1.2.0". */
    version?: string;
    /** An app for members' computers, not an installer for the site's server. */
    app?: boolean;
}

/** Products the kit doesn't manage. */
export const OTHERS: Record<string, Entry> = {
    Donation: { title: 'Donation', section: 'donate', accent: '#ec4899' },
};

type Metadata = Record<string, string | number | boolean>;

/** A product's entry: OTHERS', or the one its Polar metadata holds. */
export function entryOf(name: string, metadata: Metadata): Entry {
    const other = OTHERS[name];
    if (other) return other;
    const text = (key: string) => (typeof metadata[key] === 'string' && metadata[key] !== '' ? (metadata[key] as string) : undefined);
    const order = metadata.order;
    return {
        id: text('id'),
        title: text('title'),
        order: typeof order === 'number' ? order : undefined,
        accent: text('accent'),
        comingSoon: metadata.coming_soon === true,
        forumPost: metadata.forum_post === true,
        plans: text('plans')?.split(','),
        version: text('version'),
        app: metadata.kind === 'app',
    };
}

/** "unit3d-foo-bar-installer" becomes "Foo Bar", for a product with no title yet. */
export function titleFromName(name: string): string {
    return name
        .replace(/^unit3d-/, '')
        .replace(/-installer$/, '')
        .split('-')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}
