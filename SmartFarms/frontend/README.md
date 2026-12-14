# SmartFarms frontend

The development landing page checks the local NestJS backend and PostgreSQL through `GET /health`.

## Local development

From this directory, install dependencies with `npm ci`. Copy `.env.example` to `.env.local` on first setup. Start the backend on port 3001, then run `npm run dev` and open [SmartFarms](http://localhost:3000).

The browser reads `NEXT_PUBLIC_API_URL`. Restart the development server after changing it. For production, set it before running `npm run build`.

## Checks

Run `npm run lint` for ESLint and `npm run build` for the production build.
