# bozorcha
Бозорча барои бозори маҳаллии Тоҷикистон

```markdown
# Bozorcha Core

Маркетплейси рақамӣ барои хариду фурӯш. Лоиҳа дар асоси Supabase ва Edge Functions сохта шудааст.

## Хусусиятҳо
- Ҷустуҷӯи маҳсулот бо филтрҳо
- Эҷоди фармоиш ва идоракунии анбор
- Профили корбар
- Вебхук барои пардохт
- Амният дар сатҳи сатр (RLS)
- Индексҳо барои суръат

## Технологияҳо
- Supabase (PostgreSQL, Auth, Storage, Edge Functions)
- GitHub

## Насбкунӣ
Барои насб, дастури [deployment.md](docs/deployment.md)-ро пайравӣ кунед.

## Ҳуҷҷатҳо
- [API](docs/api.md)
- [Архитектура](docs/architecture.md)
- [Насбкунӣ](docs/deployment.md)
- [Амният](docs/security.md)

## Муаллиф
[Хайём Абдураҳмонов Tg—@PrafesrX   Insta—@a_khayom]
```

## Local admin dashboard

The repository also contains a Next.js admin dashboard. To run it locally:

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env.local`.
3. Configure the Supabase URL and anon key, the server-only service-role key, and a random `ADMIN_SESSION_TOKEN` containing at least 32 random bytes.
4. Install dependencies with `npm install`.
5. Start the app with `npm run dev` and open `http://localhost:3000/login`.

Generate the admin token with a cryptographically secure generator, for example:

```sh
openssl rand -base64 48
```

Never set `NEXT_PUBLIC_ADMIN_TOKEN` and never expose `SUPABASE_SERVICE_ROLE_KEY` to browser code. See [docs/security.md](docs/security.md) before deployment.
