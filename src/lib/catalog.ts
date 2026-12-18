// What Polar doesn't know about a product: where the site shows it, in what order, under which
// title and colour. Keyed by the product's name in Polar. A product that isn't listed here still
// appears, under Products, titled from its name.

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
}

export const CATALOG: Record<string, Entry> = {
    'unit3d-installer': { title: 'UNIT3D Installer', order: 1, accent: '#3b82f6' },
    'unit3d-announce-installer': { title: 'UNIT3D Announce', order: 2, accent: '#06b6d4', forumPost: true },
    'unit3d-easy-uploader-installer': { title: 'Easy Uploader', order: 3, accent: '#7760de', forumPost: true },
    'unit3d-theme-pack-installer': { title: 'UNIT3D Theme Pack', order: 4, accent: '#f59e0b', forumPost: true },
    'unit3d-rss-installer': { title: 'UNIT3D RSS', order: 5, accent: '#f97316', forumPost: true },
    'unit3d-api-installer': { title: 'UNIT3D API', order: 6, accent: '#10b981', forumPost: true },
    'unit3d-backup-installer': { title: 'UNIT3D Backup', order: 7, accent: '#ef4444', forumPost: true },
    'unit3d-desktop': {
        title: 'UNIT3D Desktop',
        order: 8,
        accent: '#6366f1',
        comingSoon: true,
        plans: ['unit3d-desktop-yearly'],
    },
    'unit3d-tuner-installer': { title: 'UNIT3D Tuner', order: 9, accent: '#ec4899', comingSoon: true },
    'unit3d-updater-installer': { title: 'UNIT3D Updater', order: 10, accent: '#a855f7', comingSoon: true },
    'unit3d-migrator-installer': { title: 'UNIT3D Migrator', order: 11, accent: '#84cc16', comingSoon: true },

    Donation: { title: 'Donation', section: 'donate', accent: '#ec4899' },
};

/** "unit3d-foo-bar-installer" becomes "Foo Bar", for a product not in the catalog yet. */
export function titleFromName(name: string): string {
    return name
        .replace(/^unit3d-/, '')
        .replace(/-installer$/, '')
        .split('-')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}
