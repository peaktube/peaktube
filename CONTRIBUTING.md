# Contributing to Peak Tube

Thanks for helping. Small, focused pull requests are the easiest to review and merge.

## Getting set up

Follow "Run it yourself" in the [README](README.md). A free Supabase project is enough for development.

## Before you open a pull request

- `npm run lint` passes.
- `npm run test:db` passes if you touched anything in `supabase/`.
- Database changes go in a **new** migration file in `supabase/migrations/` (named `YYYYMMDDHHMMSS_short_name.sql`). Never edit a migration that's already merged.
- Voting and submission rules belong in Postgres functions, not in the client, so they can't be bypassed.
- Never commit `.env.local` or any real key.

## Finding something to work on

Issues labeled **good first issue** are small and self-contained. If you want to take on something bigger, open an issue first so we can agree on the approach before you spend time on it.

## Reporting bugs

Open an issue with what you did, what you expected and what happened instead. Screenshots help, especially for layout bugs on phones.

## Security

If you find a way to get around the voting or submission rules, or to read data you shouldn't, please don't open a public issue. Use GitHub's "Report a vulnerability" button on the Security tab instead.

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
