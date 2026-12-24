This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Interactive map

The Map tab uses MapLibre GL with the Esri dark-gray raster basemap. Esri attribution is displayed on the map. Its administrative regions are the 272 Syria ADM3 features in `public/data/syria-adm3.geojson`, downloaded from [geoBoundaries](https://github.com/wmgeolab/geoBoundaries/tree/9469f09/releaseData/gbOpen/SYR/ADM3) (OpenStreetMap/Wambacher; ODbL 1.0).

The map defaults to faction control colors with live subdistrict frontlines and zoom-based faction emblems. Region control and faction membership are shared across the map, battles, and politics tabs, and are persisted in the browser's local storage when operating locally. Battles can capture subdistricts, opposition movements can launch uprisings, elections track votes and seats, and passed laws modify work income and battle damage.

## Supabase multiplayer

Without Supabase credentials the game continues to use its local demo state. To enable online accounts and shared world state:

1. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Never put a service-role key in a `NEXT_PUBLIC_` variable.
2. Run `supabase/schema.sql` and then `supabase/seed.sql` in the Supabase SQL Editor. The seed contains all 272 ADM3 region IDs and initializes control to `gamma` (النظام السوري). The source dataset provides romanized, not Arabic, ADM3 names, so those source labels are stored in `regions.name_ar` until localized names are available.
3. Enable Google in Supabase Auth providers and configure its redirect URLs for the local and deployed app origins.

The schema enables RLS and restricts gameplay writes to authenticated RPCs. It also adds `regions` and `battles` to the Supabase Realtime publication. Authenticated gameplay uses server-validated battle, work, mission, law, and election RPCs; missing environment variables keep the local demo flow available.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
