# AlphaFit Gym Admin

Standalone Next.js admin application. The app reuses the website's admin
dashboard, shared UI components, and cookie-based authentication.

## Local development

1. Copy `.env.local.example` to `.env.local`, install dependencies, and start
   the backend from `Backend`.
2. Start the admin app:

   ```bash
   npm install
   npm run dev
   ```

3. If `.env.local` does not exist, the dev/start script creates it from
   `.env.local.example`. Production builds do not create local environment
   files; configure the environment variables in the hosting platform.
4. Open `http://localhost:3001`. It opens the admin sign-in page directly.
   After a successful admin login, the management dashboard opens.

The public website remains available at `http://localhost:3000`. Set
`NEXT_PUBLIC_ADMIN_URL` in `Frontend/.env.local` to the admin app base URL when
you want website links to open the admin app.

## Vercel deployment

Create a Vercel project from this repository and set its Root Directory to
`Admin`. Enable **Include source files outside of the Root Directory** because
the admin app reuses components from `Frontend/`. The `vercel.json` install
command installs dependencies from both `Frontend/` and `Admin/`; keep the
default Next.js build command.

Set these Production environment variables in the Admin Vercel project:

- `NEXT_PUBLIC_API_URL=/api`
- `API_PROXY_TARGET=https://alpha-fit-gym-zeta.vercel.app`
- `NEXT_PUBLIC_WEBSITE_URL=https://alpha-fit-gym-ta8o.vercel.app`

`API_PROXY_TARGET` is the backend origin without credentials or a path. The
`/api` rewrite keeps browser authentication requests on the Admin origin.
