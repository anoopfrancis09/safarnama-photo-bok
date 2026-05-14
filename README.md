# Safarnama Shopify Headless Album Builder

React + Vite starter for a headless Shopify photo album ordering flow.

## What this includes

- Home page that fetches Shopify products
- Product images and descriptions from Shopify
- Album builder page per product at `/album/:handle`
- Choose album option/variant, quantity, size/page/cover options
- Upload/select local images
- Cover editor with title, subtitle, style and cover image
- Fabric.js page editor for each album page
- Bottom rail with page thumbnails and uploaded image thumbnails
- Add images to any page, move/resize them, and add editable text
- Preview album before cart in a modal with realistic react-pageflip leaf turning
- Download a frontend-generated PDF preview of the finished album design
- Add designed album to Shopify cart with custom line attributes
- Cart page with quantity update, item removal and Shopify checkout redirect
- Checkout uses Shopify's returned `cart.checkoutUrl`
- Uses `react-pageflip` for book-like cover/page leaf turning

## Important MVP note

This version is intentionally frontend-only so you can test the flow quickly.
Uploaded image previews and album design JSON are stored in browser IndexedDB under:

```text
safarnama_album_designs
```

For production, replace this with a backend/storage flow:

```text
Upload original images to Vercel Blob / S3 / Cloudinary
Save design JSON in Supabase / Vercel Postgres / your database
Attach only designId and summary attributes to the Shopify cart line
Receive Shopify order webhook after payment
Mark the album design as paid / ready for production
```

## Setup

Install dependencies:

```bash
npm install
```

Run locally:

```bash
npm run dev
```

Build:

```bash
npm run build
```

## Shopify config

The project already includes the provided public Storefront API values in `.env`:

```env
VITE_SHOPIFY_STORE_DOMAIN=safarnama-books.myshopify.com
VITE_SHOPIFY_STOREFRONT_PUBLIC_TOKEN=f311d4fdb20a78a8fbe58875ef2771b1
VITE_SHOPIFY_API_VERSION=2026-04
```

The Storefront public token is okay to use in a browser-based app. Do not put Shopify Admin API tokens or private Storefront tokens in a Vite frontend app.

## Shopify product setup

Create album products in Shopify with variants for options that affect price/availability.

Recommended variant options:

```text
Size: 8x8, 10x10, 12x12
Pages: 20 Pages, 40 Pages, 60 Pages
Cover: Hardcover, Leather Cover
```

The album builder reads the variant selected options and shows them in the first step.

## What gets sent to Shopify cart

The app adds the selected Shopify product variant to cart and attaches these cart line attributes:

```text
designId
coverTitle
albumOption
uploadedImages
pagesDesigned
```

The full design is stored locally for MVP. In production, store the full design on your backend and use `designId` to connect the Shopify order to the saved design.

## Important Shopify checks

If products do not appear:

1. Product must be `Active` in Shopify Admin.
2. Product must be published to the `Headless` sales channel.
3. The Storefront API token must have product read access.
4. Product must have at least one variant.

If checkout asks for a store password:

1. Go to Shopify Admin → Online Store → Preferences.
2. Disable password protection if your plan allows it.
3. Development stores may remain password protected until transferred or placed on a paid plan.

## Main files

```text
src/lib/shopify.ts                    Shopify GraphQL queries and mutations
src/lib/pdfExport.ts                  Frontend jsPDF album preview generator
src/context/CartContext.tsx           Cart state and Shopify cart ID persistence
src/pages/HomePage.tsx                Product listing page
src/pages/AlbumBuilderPage.tsx        Guided album design flow
src/pages/CartPage.tsx                Cart and checkout page
src/components/ProductCard.tsx        Product display and start-design button
src/components/CartLineItem.tsx       Cart line quantity/remove UI and design metadata
src/components/FabricPageEditor.tsx  Fabric.js canvas page editor
src/types/album.ts                    Album design types
src/types/shopify.ts                  Shopify API response types
```

## Album preview flipbook

The builder preview step now opens a modal and renders the album using `react-pageflip`, matching the realistic page-leaf behaviour from the StPageFlip demo style.

```text
Preview step
  ↓
Open page-flip preview modal
  ↓
Hard front cover
  ↓
Individual edited page leaves
  ↓
Hard back cover
```

Users can flip by clicking the page corners, swiping on touch devices, or using the previous/next controls. The first and last leaves are styled as cover pages, while the inner leaves use the saved Fabric.js page previews.

The dependency is included in `package.json`:

```json
"fabric": "^7.3.1",
"react-pageflip": "^2.0.3",
"jspdf": "^4.2.1"
```



## Fabric.js page editor

The `Pages` step now uses Fabric.js. The editor supports:

```text
Select a page from the bottom page rail
Click an uploaded image thumbnail to add it to that page
Drag images/text around the page
Resize images using corner handles
Add editable text blocks
Bring objects forward / send objects backward
Delete the selected object
Clear the current page
```

Each page saves:

```text
Fabric JSON - for editing again later
JPEG preview - for the page-flip modal preview
```

For production, store the Fabric JSON and exported print image/PDF in backend storage, then attach only the `designId` to Shopify cart line attributes.



## PDF preview export

The `Preview` step now has a **Download PDF preview** action. This generates a browser-side PDF using `jsPDF` so you can quickly review how the front cover, edited Fabric.js pages, and back cover look as a single document.

```text
Preview step
  ↓
Download PDF preview
  ↓
Browser generates front cover + pages + back cover
  ↓
PDF downloads to the user's device
```

This is intended for preview/testing. For production print workflows, generate a high-resolution print-ready PDF on the backend so you can control DPI, bleed, margins, crop marks, colour handling, and file size more reliably.

The dependency is included in `package.json`:

```json
"jspdf": "^4.2.1"
```

## Storage note

Large uploaded image data and Fabric.js page previews should not be saved in `localStorage`, because browsers usually allow only a small quota there. This project now saves completed album designs in IndexedDB before adding to cart, which is more suitable for larger client-side drafts. For production, upload originals and final print files to backend/cloud storage and save only the `designId` in Shopify cart line attributes.
