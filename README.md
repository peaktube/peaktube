# Peak Tube

A community-curated list of the best videos on YouTube. People submit videos, others watch and vote, and only the winners get in. Everything plays in YouTube's official embed, so creators keep their views.

This is the web app (Next.js + Supabase). The iOS app comes later.

## Setup

1. **Supabase project.** Create one, then apply the migrations in `supabase/migrations/` in order (Supabase CLI `supabase db push`, or paste them into the SQL editor). The last one turns on `pg_cron` and schedules `run_maintenance()` every 15 minutes.
2. **Auth.** In Supabase → Authentication:
   - URL configuration: set the Site URL and add `http://localhost:3000/auth/callback` (and your production URL) to the redirect URLs.
   - Providers: email is on by default (magic link). For Google, create an OAuth client in Google Cloud and paste its ID and secret into the Google provider.
3. **YouTube Data API key.** Google Cloud console → enable "YouTube Data API v3" → create an API key.
4. **Env.** `cp .env.example .env.local` and fill it in. `ANTHROPIC_API_KEY` is optional; without it, submitters pick the topic and format themselves.
5. `npm install && npm run dev`

### Seeding launch videos

Fill `seed/videos.json` with your hand-picked videos (`url`, `topic`, `format`, `reason`; slugs are in the first migration), then `npm run seed`. They're inserted as already approved.

## How it works

All voting rules live in Postgres, so clients can't bypass them:

| Piece | Where |
|---|---|
| Tunable numbers (vote thresholds, caps, watch requirement, …) | `app_config` table: change a row, no deploy needed |
| Watch gating | `record_watch()`: the player reports playback seconds, credited no faster than wall-clock time |
| Submitting + rules + daily cap | `submission_problem()`, `submit_video()` |
| Voting + Wilson confidence + approve/reject | `cast_review_vote()` → `evaluate_review()` |
| Ongoing votes, trending scores | `cast_video_vote()`, `refresh_video_scores()` |
| Expiry, re-votes, trending bonus, badges | `run_maintenance()` (pg_cron) |
| Feeds (topics, formats, mutes, watched, length) | `feed()` |

Votes are private (RLS: you can only read your own) and can only be written through those functions.

`npm run test:db` runs the migrations in an in-memory Postgres and walks the whole loop.

## Not built yet

- "Connect YouTube" (liking on Peak Tube also likes on YouTube). Needs Google's app verification for the YouTube scope.
- Using the video transcript for auto-categorizing (title, description and tags are used for now).
- Everything in the spec's "Later versions" list, and the iOS app.
