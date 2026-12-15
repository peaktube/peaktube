# Peak Tube

**The best of YouTube, voted by the community.** People submit videos, others watch and vote, and only the winners make the front page.

**Try it: [peaktube.pages.dev](https://peaktube.pages.dev)** (no account needed to browse and watch)

<!-- TODO: replace with a 10-15s demo GIF (scroll the feed, vote on a video, play one) -->
![Peak Tube](public/og.jpg)

## Why

The YouTube homepage rewards whatever keeps you clicking, so clickbait wins and the videos you'd actually recommend to a friend get buried. Peak Tube is a front page for YouTube that people vote on instead of an algorithm tuned for watch time. Every video plays in YouTube's own embedded player, so creators still get every view.

## How it works

- **Submit.** Anyone with an account can submit a YouTube video (Shorts are ruled out), with a topic, a format and one line on why it's worth watching.
- **The vote queue.** New submissions go to a queue. A vote only counts after you've actually watched enough of the video: half of it, or 5 minutes for long ones. Playback is credited no faster than real time.
- **Approve or reject.** After 25 votes, a submission is approved or rejected using a Wilson confidence bound, not a raw percentage. Voters who agree with the final outcome more often get slightly more weight (up to 1.5×).
- **Daily submission caps.** Everyone starts at 3 submissions a day. If your submissions keep getting rejected you drop to 1; if they keep getting approved you go up to 5 and earn a Trusted Curator badge.
- **It stays honest.** Approved videos keep collecting up and down votes. Ones that fall too low go back to a re-vote.
- **Browse.** Category feeds, daily, weekly and monthly trending, search, collections, a leaderboard of curators, and a "For you" feed.

All of the voting rules live in Postgres functions, so clients can't bypass them, and every tunable number sits in one `app_config` table.

## Run it yourself

You need Node 20+, a [Supabase](https://supabase.com) project and a YouTube Data API key.

1. **Database.** Apply the migrations in `supabase/migrations/` in order (`supabase db push`, or paste them into the SQL editor). The last one turns on `pg_cron` and schedules maintenance every 15 minutes.
2. **Auth.** In Supabase → Authentication, set the Site URL and add `http://localhost:3000/auth/callback` to the redirect URLs. Email sign-in works out of the box; Google is optional.
3. **YouTube key.** In Google Cloud, enable "YouTube Data API v3" and create an API key.
4. **Env.** `cp .env.example .env.local` and fill it in. `ANTHROPIC_API_KEY` is optional; without it, submitters pick the topic and format themselves.
5. `npm install && npm run dev`, then open http://localhost:3000.

To fill an empty site, add hand-picked videos to `seed/videos.json` and run `npm run seed`. To make yourself an admin, insert your sign-in email into the `admins` table.

**Stack:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS · Supabase (Postgres, Auth, RLS, pg_cron) · YouTube Data API · deployed on Vercel.

### Where the logic lives

| Piece | Where |
|---|---|
| Tunable numbers (thresholds, caps, watch requirement, …) | `app_config` table: change a row, no deploy needed |
| Watch gating | `record_watch()` |
| Submitting, rules and daily cap | `submission_problem()`, `submit_video()` |
| Queue votes, confidence, approve/reject | `cast_review_vote()` → `evaluate_review()` |
| Ongoing votes and trending scores | `cast_video_vote()`, `refresh_video_scores()` |
| Expiry, re-votes, badges | `run_maintenance()` (pg_cron) |
| Feeds | `feed()` |

Votes are private (RLS: you can only read your own) and can only be written through those functions. `npm run test:db` runs every migration in an in-memory Postgres and walks the whole loop.

## Roadmap

- "Connect YouTube": liking a video on Peak Tube also likes it on YouTube
- Using transcripts to suggest a video's topic
- Better ways to keep voting quality high as more people join
- Native mobile apps

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md), and look for issues labeled **good first issue**.

If you like the idea, a star helps other people find it.

## License

[MIT](LICENSE)
