# AlphaFit Gym Frontend

Next.js App Router frontend foundation for AlphaFit Gym. Website pages and authentication UI are intentionally not implemented in this setup step.

## Development setup

1. Copy `.env.local.example` to `.env.local`.
2. Set `NEXT_PUBLIC_API_URL` to `/api`, `API_PROXY_TARGET` to the backend
   origin (without `/api`), and `NEXT_PUBLIC_ADMIN_URL` to the standalone
   admin app URL. The API proxy keeps authentication cookies same-origin.
3. Install dependencies if needed and run the development server:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

The admin app runs separately from the public website. Start it from the
repository's `Admin` folder and open `http://localhost:3001`.

## Available checks

```bash
npm run typecheck
npm run lint
npm run build
```

## Project layout

- `src/app`: App Router routes, root layout, and global styles.
- `src/components`: reusable UI, layout, common, and form components.
- `src/services/api.ts`: shared Axios instance with cookie credentials and normalized errors.
- `src/config`: runtime configuration sourced from environment variables.
- `src/hooks`, `src/contexts`, `src/lib`, `src/types`, `src/utils`: extension points for future features.
- `public/images` and `public/icons`: static asset locations.

Authentication is prepared for the backend's HTTP-only cookie using Axios `withCredentials`; do not store JWTs in browser storage.

Homepage photography is stored locally in `public/images` for reliable loading and optimized with `next/image`. The current images were downloaded from Unsplash photo IDs `photo-1534438327276-14e5300c3a48` and `photo-1517836357463-d25dfeac3438`.

## Design system

The shared tokens in `src/app/globals.css` use the official Slate Blue (`#3D4F5A`), Fog (`#E2DECE`), Aloe (`#73795D`), and Charcoal (`#2E2C26`) palette. Tailwind CSS 4 utilities are exposed from these CSS variables; there is no Tailwind 3 configuration.

Use the shared components in `src/components/ui` rather than duplicating controls. `Input` supports native text, email, password, and phone types; `Textarea` is used for multiline input. Components expose labels, descriptions, errors, focus states, and disabled states where applicable.

Responsive layout defaults: mobile below `48rem`, tablet from `48rem`, laptop from `64rem`, and desktop from `80rem`. Prefer the included `sm`, `md`, `laptop`, and `desktop` utility breakpoints and mobile-first layouts. Use `animate-fade-in`, `animate-slide-up`, and `transition-interactive` sparingly; reduced-motion preferences are respected globally.
