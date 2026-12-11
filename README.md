# Crate Album Charts

Build and share album chart grids with song previews (Apple Music, Deezer, Bandcamp, YouTube).

## Local Development

Requires Node.js 22+ and [Bun](https://bun.sh) (or npm).

```sh
bun install
cp .env.example .env.local
# Fill in DATABASE_URL (and optionally YOUTUBE_API_KEY)
bun run dev
```

Initialize the database table once:

```sh
psql "$DATABASE_URL" -f sql/schema.sql
```

## Deploying to Vercel (Free Hobby Plan)

1. Import this GitHub repository in [Vercel](https://vercel.com/new).
2. Add a free Postgres database from the Vercel Marketplace (e.g. **Neon**), which automatically sets `DATABASE_URL` / `POSTGRES_URL`.
3. Run the SQL in [`sql/schema.sql`](sql/schema.sql) once in your database's SQL editor to create the `public.charts` table.
4. Set `YOUTUBE_API_KEY` in **Project Settings → Environment Variables** (optional, for YouTube playback).
5. Deploy — `vite build` uses Nitro's `vercel` preset to emit `.vercel/output` targeting `nodejs22.x`.
