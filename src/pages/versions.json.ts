// Each add-on's latest release, for the `unit3d` command on customers' servers: it compares them
// with what's installed and says what to download.
import type { APIRoute } from 'astro';
import { absolute } from '../lib/paths';
import { store } from '../lib/store';

export const GET: APIRoute = async () => {
    const { items } = await store();
    const products = items
        .filter((item) => item.addon !== null && item.version !== null && !item.comingSoon)
        .map((item) => ({
            id: item.addon,
            name: item.title,
            version: item.version,
            url: absolute(`products/${item.slug}/`),
        }));
    return new Response(`${JSON.stringify({ products }, null, 4)}\n`, {
        headers: { 'Content-Type': 'application/json' },
    });
};
