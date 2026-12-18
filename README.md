# HDInnovations

The store for HDInnovations' UNIT3D installers and add-ons: <https://hdinnovations.github.io/HDInnovations/>

Polar is the source of truth. Every build reads the products, prices, descriptions, covers,
checkout links and discount codes from Polar, so the site keeps itself up to date:

- **New or changed product:** shows up on the next build, with its Polar description and cover.
- **Discount code:** a code with a start or end date, or a usage limit, appears on its own. The site
  shows the discounted price, applies the code at checkout and counts down in a banner. When the code
  ends, the page goes back to the normal price, even before the next build.
- **Checkout:** opens over the page with Polar's embedded checkout. Without JavaScript, the links go
  to Polar as normal. Either way, Polar sends the buyer to the product's thank-you page after paying.

GitHub Actions rebuilds the site on every push to `main`, every hour, and from the Actions tab
(**Deploy → Run workflow**) when you want a change live right away.

## What Polar doesn't know

Each add-on's Polar metadata holds what the site needs beyond Polar's own fields: its title on
the site, order, colour, whether it is **coming soon** (shown, but not for sale), whether its
download has a forum post, its plans and its latest release. `unit3d-kit polar sync` writes it
from the add-on's `product.toml`, and each release records its version. Products the kit doesn't
manage (the donation) are listed in [`src/lib/catalog.ts`](src/lib/catalog.ts) instead. A product
in neither still appears, under Products, titled from its name.

A subscription sold monthly and yearly is two products in Polar. List the second under the first's
`plans` in its `product.toml` (as `unit3d-desktop` lists `unit3d-desktop-yearly`): the site shows
them as one product with both prices ("$5 / month or $50 / year") and its trial, and their
checkout link holds both.

[`versions.json`](https://hdinnovations.github.io/HDInnovations/versions.json) lists each add-on's
latest release, for the `unit3d` command on customers' servers.

Every product that is for sale needs a checkout link of its own in Polar (**Products → Checkout
Links**, with only that product and its plans), whose **Success URL** is the product's thank-you page:
`https://hdinnovations.github.io/HDInnovations/thanks/<product name>/`. That page has the next steps
and the install commands. The build stops and lists every link to fix, with the exact URL to set,
rather than showing a product nobody can buy or a buyer nowhere to go after paying.

The description's first line, in bold, becomes the product's tagline on the site; the rest is its
product page.

## Setup

1. **Polar token.** In Polar, under **Settings → Developers**, create an organization access token
   with only these read scopes: `products:read`, `checkout_links:read`, `discounts:read`. It never
   leaves the build.
2. **GitHub secret.** Add the token as the repository secret `POLAR_ACCESS_TOKEN`
   (**Settings → Secrets and variables → Actions**).
3. **Pages.** Under **Settings → Pages**, set **Source** to **GitHub Actions**.
4. **Embedded checkout.** In Polar, under **Settings → Embedding**, allow
   `https://hdinnovations.github.io`.

## Working on it locally

Needs Node 24 (`nvm install`, which reads `.nvmrc`) and [Bun](https://bun.sh).

```sh
cp .env.example .env    # then put the token in .env
bun install
bun run dev             # http://localhost:4321/HDInnovations/
bun run check           # type-check
bun run build           # the site, in dist/
```
