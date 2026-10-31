<div align="center">

# 💳 MoneyScope

### Never Miss a Payment Again

**A modern personal finance hub for tracking bills, income, assets, and recurring payments**

[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://reactjs.org/)
[![TanStack](https://img.shields.io/badge/TanStack-FF4154?style=for-the-badge&logo=react&logoColor=white)](https://tanstack.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)

[🚀 Quick Start](#-quick-start) • [✨ Features](#-features) • [🛠️ Tech Stack](#️-tech-stack) • [📖 Documentation](#-documentation)

</div>

---

## 🎯 Why MoneyScope?

Tired of late fees and missed payment deadlines? **MoneyScope** consolidates bills, income, and assets into one intuitive dashboard. Track credit card statements, loan installments, monthly bills, and more—all in one place.

### ✨ Features

<table>
<tr>
<td width="50%">

**📅 Payment Tracking**
- Track multiple credit cards and their billing cycles
- Monitor loan payment schedules
- Manage recurring bills and subscriptions

</td>
<td width="50%">

**💰 Financial Overview**
- Dashboard view of upcoming payments
- Automatic calculation of total dues
- Visual payment calendar with daily totals

</td>
</tr>
<tr>
<td width="50%">

**🎨 Modern UI**
- Scroll-triggered entrance animations
- Glassmorphism header with frosted blur effect
- Responsive design for all devices
- Premium feature card shimmer borders on hover

</td>
<td width="50%">

**⚡ Performance**
- Lightning-fast with React 19
- Type-safe with TypeScript
- Optimized with Vite 7
- Lightweight IntersectionObserver-based animations

</td>
</tr>
<tr>
<td width="50%">

**🔐 Authentication**
- Email/password sign up & sign in
- Email verification flow
- Forgot password / reset by email
- Profile settings (name, email, password)
- Session management with better-auth

</td>
<td width="50%">

**📝 Content Pages**
- About page with mission, values, timeline & team
- Privacy Policy and Terms of Service
- Footer with contact email and legal links
- Custom animated 404 page

</td>
</tr>
</table>

---

## 🚀 Quick Start

Get up and running in less than a minute:

```bash
# Clone the repository
git clone https://github.com/<your-username>/moneyscope.git
cd moneyscope

# Install dependencies
npm install

# Configure the local environment, then set BETTER_AUTH_SECRET in .env
# (openssl rand -hex 32). See "Environment & Database" below.
cp .env.example .env

# Start a local Postgres, generate the Prisma client, create the tables and demo data
npm run db:start
npx prisma generate
npx prisma migrate dev
npm run seed

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in with **demo@example.com / password1234**. 🎉

---

## 🛠️ Tech Stack

Built with modern, cutting-edge technologies:

| Category | Technologies |
|----------|-------------|
| **Frontend** | React 19, TypeScript |
| **Routing** | TanStack Router (File-based) |
| **Forms** | TanStack Form |
| **Styling** | Tailwind CSS 4.0 |
| **Build Tool** | Vite 7 |
| **Server** | Nitro (TanStack Start) |
| **Database** | Supabase PostgreSQL via Prisma ORM |
| **Auth** | better-auth (email/password) |
| **Monitoring** | Sentry |
| **Calendar** | FullCalendar |
| **Icons** | Lucide React |
| **Testing** | Vitest |

---

## 📖 Documentation

### 📦 Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server on port 3000 |
| `npm run build` | Build for production (does not type-check; run `npx tsc --noEmit` for that) |
| `npm run start` | Run the production build from `.output/` |
| `npm run test` | Run test suite |
| `npm run preview` | Preview production build |
| `npm run lint` | Lint code with ESLint |
| `npm run db:start` / `npm run db:stop` | Start / stop the local Postgres |
| `npm run seed` | Reset the demo user and sample payments in the local database |
| `npm run db:migrate:prod` | Apply pending migrations to the production database |

### 🗄️ Environment & Database

There are two environments, each with its own database:

| | Local | Production |
|---|---|---|
| Runs | `npm run dev` | Netlify |
| Database | Postgres on your machine | Supabase Postgres |
| Settings | `.env` (see [`.env.example`](.env.example)) | Netlify environment variables |
| Email | Links printed to the terminal | Resend |
| Migrations | `npx prisma migrate dev` | `npm run db:migrate:prod` |

**Local database**

`npm run db:start` starts a Postgres in the background with `npx prisma dev`, on the fixed ports `.env.example` expects; `npm run db:stop` stops it, and the data is kept between restarts. `npm run seed` resets the demo user and refuses to run against anything but a local database.

**Production database (Supabase)**

The app uses the Prisma ORM against a Supabase-hosted Postgres database. In the Supabase dashboard, open the project, click **Connect**, and copy two connection strings:

| Variable | Supabase connection | Set in |
|----------|--------------------|--------|
| `DATABASE_URL` | Transaction pooler (port `6543`) | Netlify environment variables and `.env.production` |
| `DIRECT_URL` | Session pooler (port `5432`) | `.env.production` |

`.env.production` is gitignored and only read by `npm run db:migrate:prod`, which applies pending migrations to Supabase. Deploys never migrate, so run it before deploying code that needs a new migration. The migrations enable row level security on every table, so Supabase's public Data API cannot read them; the app connects as the table owner and is unaffected.

The Prisma client is generated into `generated/prisma/` (gitignored), so run `npx prisma generate` after every install and after any change to `prisma/schema.prisma`.

**Connection pooling**

- The server keeps a single `pg` pool per instance (`src/lib/prisma.ts`), reused across requests and across dev hot reloads.
- Limits are set with `DATABASE_POOL_MAX` (default `5`), `DATABASE_POOL_IDLE_TIMEOUT_MS` (default `10000`) and `DATABASE_POOL_CONNECTION_TIMEOUT_MS` (default `10000`, long enough for a cold serverless start).
- On serverless hosts every instance has its own pool, so keep `DATABASE_POOL_MAX` small and use the Supabase pooler URL for `DATABASE_URL`.
- `GET /api/health` runs a test query and reports pool usage (`max`, `total`, `idle`, `waiting`).
- The pool is closed on `SIGTERM`/`SIGINT` when running `npm run start`.

**Auth**

- `BETTER_AUTH_URL` and `BETTER_AUTH_SECRET` are required in production.
- Without `RESEND_API_KEY`, email verification and password reset links are printed to the server console instead of being emailed, which is how you complete those flows locally.
- Password reset: `/auth/forgot-password` emails a link that is valid for 1 hour and can be used once; `/auth/reset-password` sets the new password and signs the user out of all sessions. The response is the same whether or not the email is registered.
- Auth endpoints are rate limited in production per client IP (as reported by Netlify), for example 3 sign-in attempts per 10 seconds. Counters are stored in the `rateLimit` table.

**Error monitoring (Sentry)**

Set `SENTRY_DSN` (server) and `VITE_SENTRY_DSN` (browser) to enable error reporting, and `SENTRY_AUTH_TOKEN` at build time to upload source maps. All three are optional: with no DSN, Sentry is disabled and the app runs normally. Default PII collection (IP addresses, cookies, request headers) is turned off.

### 🏗️ Project Structure

```
moneyscope/
├── src/
│   ├── components/
│   │   ├── about/           # About page (mission, values, timeline, team)
│   │   ├── auth/            # Auth layout, login, signup, password reset
│   │   ├── dashboard/       # Dashboard, stats, payment cards, calendar, server functions
│   │   ├── landing/         # Hero, Features, CTA, Footer
│   │   ├── legal/           # Privacy Policy and Terms of Service pages
│   │   ├── settings/        # Profile settings page
│   │   ├── Header.tsx       # Glassmorphism header with scroll effect
│   │   └── NotFound.tsx     # Animated 404 page
│   ├── routes/              # File-based routing (auto-generates route tree)
│   │   ├── __root.tsx       # Root layout (Header, devtools, route transitions)
│   │   ├── index.tsx        # Landing page (/)
│   │   ├── about.tsx        # About page (/about)
│   │   ├── privacy.tsx      # Privacy Policy (/privacy)
│   │   ├── terms.tsx        # Terms of Service (/terms)
│   │   ├── dashboard.tsx    # Dashboard (/dashboard, authenticated)
│   │   ├── auth/            # Auth routes (login, signup, verify-email, forgot/reset password)
│   │   ├── settings/        # Settings routes (/settings/profile)
│   │   └── api/             # API routes (auth handler, health check)
│   ├── lib/
│   │   ├── auth.ts          # better-auth server config
│   │   ├── auth-client.ts   # better-auth browser client
│   │   ├── prisma.ts        # Prisma client and pooled pg connection
│   │   ├── db-pool.ts       # Pool settings read from the environment
│   │   └── email.ts         # Verification and password reset emails
│   ├── utils/
│   │   ├── auth.functions.ts# Auth server functions
│   │   ├── route-guards.ts  # Auth redirect guards
│   │   └── useScrollReveal.ts # IntersectionObserver scroll animation hook
│   ├── router.tsx           # Router setup (and browser Sentry init)
│   ├── server.ts / start.ts # Server entry and global middleware (Sentry)
│   └── styles.css           # Global styles, keyframes, animations, dark mode vars
├── generated/prisma/        # Generated Prisma client (gitignored; `npx prisma generate`)
├── prisma/                  # Database schema and migrations
├── public/                  # Static assets (logo, favicon, manifest)
└── vite.config.ts           # Vite configuration
```

### 🔧 Key Concepts

#### File-Based Routing
Routes are automatically generated from files in `src/routes/`:
```tsx
// src/routes/about.tsx
import { createFileRoute } from '@tanstack/react-router'
import { AboutPage } from '@/components/about/AboutPage'

export const Route = createFileRoute('/about')({
  component: AboutPage,
})
```

#### Server Functions
All data access goes through type-safe server functions with full IntelliSense. They live next to the feature that uses them (`src/components/dashboard/dashboard.functions.ts`, `src/utils/auth.functions.ts`) and are called directly from route loaders and components. Protected server functions re-check the session and email verification, and read and write PostgreSQL through Prisma:
```tsx
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export const getLoansFn = createServerFn({ method: 'GET' })
  .handler(async () => {
    const session = await auth.api.getSession({
      headers: Object.fromEntries(getRequest().headers.entries()),
    })
    if (!session?.user || session.user.emailVerified !== true) {
      throw new Error('Unauthorized')
    }
    return prisma.loan.findMany({ where: { userId: session.user.id } })
  })
```
Loader data is the source of truth: after a mutation, components call `router.invalidate()` so the route loaders re-run.

#### Styling Guide
**Typography**
- Headings: `Sora`
- Body/UI: `Manrope`

**Colors**
- Primary: Emerald/Teal gradient (`from-emerald-600 to-teal-600`)
- Accents: Cyan, Emerald, and Teal variants for status and highlights
- Surface: White with soft gray borders for cards and panels

**Animations**
- Scroll-reveal via `.reveal` / `.visible` CSS classes
- Custom keyframes: `fade-in-up`, `float`, `shimmer`, `scale-in`, `slide-in-left/right`
- Feature card hover shimmer via `.feature-card` CSS class
- Glassmorphism header via `backdrop-blur-xl` on scroll

**UI Patterns**
- Cards use rounded corners (`rounded-2xl`) and soft shadows (`shadow-sm`/`shadow-lg`)
- Buttons are pill‑like with subtle lift on hover
- Use consistent spacing (`gap-3` to `gap-6`) for rhythm

---

## 🗺️ Roadmap

- [x] 🔐 User authentication with email verification
- [x] 📊 Dashboard with payment tracking
- [x] 📅 Payment calendar with daily totals
- [x] ➕ Add/edit/delete payments (credit cards, loans, bills)
- [x] 👤 Profile settings (name, email, password)
- [x] 🔑 Forgot password flow
- [x] 📝 About page, Privacy Policy and Terms of Service
- [x] 🎨 Scroll animations and glassmorphism effects
- [x] 💾 Cloud storage in PostgreSQL, synced across devices
- [x] ✅ Mark payments as paid, with a payment history
- [ ] 📱 Mobile app (React Native)
- [ ] ✨ Smart add: scan a photo or PDF of a bill or EMI notice and the payment is saved, or fill in the form from a pasted bill (built; reads with Gemini when `GEMINI_API_KEY` is set, otherwise Claude with `ANTHROPIC_API_KEY`)
- [ ] 📊 Payment analytics
- [ ] 📈 Spending insights and reports
- [ ] 🌐 Multi-currency support

---

## 🤝 Contributing

Contributions are welcome! Here's how you can help:

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

Please ensure:
- ✅ All tests pass (`npm run test`)
- ✅ Code builds successfully (`npm run build`)
- ✅ Code follows the existing style

---

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

---

## 👤 Author

**Mir Sameer Irfan**

- GitHub: [@MirSameerIrfan](https://github.com/MirSameerIrfan)

---

## 🙏 Acknowledgments

Built with amazing open-source projects:
- [React](https://reactjs.org/) - UI library
- [TanStack](https://tanstack.com/) - Router, Form, and Start
- [Tailwind CSS](https://tailwindcss.com/) - Styling framework
- [Vite](https://vitejs.dev/) - Build tool
- [Prisma](https://www.prisma.io/) - Database ORM
- [better-auth](https://www.better-auth.com/) - Authentication
- [FullCalendar](https://fullcalendar.io/) - Calendar component
- [Lucide](https://lucide.dev/) - Icon library

---

<div align="center">

**⭐ Star this repo if you find it helpful!**

Made with ❤️ by [Mir Sameer Irfan](https://github.com/MirSameerIrfan)

</div>
