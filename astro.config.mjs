// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
    site: 'https://hdinnovations.github.io',
    base: '/HDInnovations',
    trailingSlash: 'always',
    build: { format: 'directory' },
    image: {
        // Product covers and pictures come from Polar; the build optimises them.
        domains: ['polar-public-files.s3.amazonaws.com'],
    },
    vite: {
        // Keep CSS readable by browsers a few years old (e.g. "max-width" media queries, not
        // the newer "width <=" form Safari only reads since 16.4).
        build: { cssTarget: ['chrome100', 'edge100', 'firefox100', 'safari14', 'ios14'] },
    },
});
