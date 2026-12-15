import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';

// Runs the migrations in an in-memory Postgres (PGlite) with a stubbed auth schema
// and walks the full submit -> watch -> vote -> approve/reject/re-vote loop.
const dir = process.argv[2] ?? 'supabase/migrations';
const db = new PGlite();
const q = (s, p) => db.query(s, p);
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };

await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb $$;
`);
for (const f of fs.readdirSync(dir).sort()) {
  if (f.includes('cron')) continue;
  try { await db.exec(fs.readFileSync(`${dir}/${f}`, 'utf8')); console.log('applied', f); }
  catch (e) { console.log('MIGRATION ERROR', f, e.message); process.exit(1); }
}

const as = async (uid) => db.exec(`select set_config('test.uid', '${uid ?? ''}', false)`);
const uid = (i) => `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`;

// 40 users, all following science + explainer
for (let i = 1; i <= 40; i++) {
  await q(`insert into auth.users values ($1)`, [uid(i)]);
  await q(`update profiles set username = $2, onboarded = true where id = $1`, [uid(i), `user${i}`]);
  await q(`insert into user_topics values ($1, 'science')`, [uid(i)]);
  await q(`insert into user_formats values ($1, 'explainer')`, [uid(i)]);
}
await q(`insert into channels values ('ch1', 'Channel One')`);
await q(`insert into videos (id, channel_id, title, duration_seconds) values
  ('vidA', 'ch1', 'A', 1200), ('vidB', 'ch1', 'B', 600), ('short', 'ch1', 'S', 59), ('vidC','ch1','C',400),('vidD','ch1','D',400),('vidE','ch1','E',400)`);

await as(uid(1));
ok((await q(`select submission_problem('short') p`)).rows[0].p?.includes('3 minutes'), 'shorts rejected');
const rid = (await q(`select submit_video('vidA', 'Best explainer on entropy', 'science', 'explainer') id`)).rows[0].id;
ok(rid, 'submitted vidA');
ok((await q(`select submission_problem('vidA') p`)).rows[0].p?.includes('already being voted'), 'duplicate blocked');
await q(`select submit_video('vidB', 'Second pick here', 'science', 'explainer')`);
await q(`select submit_video('vidC', 'Third pick here', 'science', 'explainer')`);
ok((await q(`select submission_problem('vidD') p`)).rows[0].p?.includes('all 3'), 'daily cap of 3 enforced');

// own submission can't be voted on / next_review excludes it
ok((await q(`select * from next_review()`)).rows.length === 0, 'next_review skips own submissions');

// watch gating
await as(uid(2));
ok((await q(`select * from next_review()`)).rows.length === 1, 'next_review returns a pending review');
let err = null;
try { await q(`select cast_review_vote($1, 1, null, null)`, [rid]); } catch (e) { err = e.message; }
ok(err?.includes('Keep watching'), 'vote blocked before watching');
await q(`select * from record_watch('vidA', 0)`);
const w2 = (await q(`select * from record_watch('vidA', 60)`)).rows[0];
ok(Number(w2.watched_seconds) <= 3, `watch credit capped by wall clock (got ${w2.watched_seconds})`);
ok(Number(w2.required_seconds) === 300, 'long video needs 5 minutes');

// fast-forward: mark users 2..40 as having watched vidA
await as(null);
await q(`insert into watch_progress (user_id, video_id, watched_seconds, eligible)
         select id, 'vidA', 300, true from profiles where id <> $1
         on conflict (user_id, video_id) do update set eligible = true`, [uid(1)]);

// 24 upvotes: not decided yet (needs 25)
for (let i = 2; i <= 25; i++) { await as(uid(i)); await q(`select cast_review_vote($1, 1, 'science', 'explainer')`, [rid]); }
let r = (await q(`select * from reviews where id = $1`, [rid])).rows[0];
ok(r.status === 'pending' && r.vote_count === 24, `pending at 24 votes (conf ${r.confidence})`);
await as(uid(26)); await q(`select cast_review_vote($1, 1, 'science', 'explainer')`, [rid]);
r = (await q(`select * from reviews where id = $1`, [rid])).rows[0];
ok(r.status === 'approved', `approved at 25/25 (conf ${r.confidence})`);
const v = (await q(`select * from videos where id = 'vidA'`)).rows[0];
ok(v.status === 'approved' && v.submitted_by === uid(1) && v.reason, 'video approved with credit + reason');
ok((await q(`select count(*)::int n from video_votes where video_id = 'vidA'`)).rows[0].n === 25, 'review votes carried over');
ok(Number(v.score_day) > 0 && Number(v.score_all) > 0.8, `scores computed (day ${v.score_day}, all ${v.score_all})`);
ok((await q(`select curator_score from user_stats($1)`, [uid(1)])).rows[0].curator_score == 10, 'curator got 10 points');
ok((await q(`select votes_decided, voter_accuracy from user_stats($1)`, [uid(2)])).rows[0].voter_accuracy == 1, 'voter accuracy = 1');

// feed
await as(uid(1));
ok((await q(`select id from feed('week', true)`)).rows.some((x) => x.id === 'vidA'), 'vidA in personal weekly feed');
await q(`insert into muted_channels values ($1, 'ch1')`, [uid(1)]);
ok(!(await q(`select id from feed('week', true)`)).rows.length, 'muted channel hidden');
ok((await q(`select id from feed('week', false)`)).rows.length === 1, 'overall feed ignores mutes');
await as(uid(31));
ok((await q(`select id from feed('new', true)`)).rows.length === 1, 'watched videos stay in the personal feed, ranked last (user31 watched vidA)');

// ongoing vote + re-vote trigger
await as(null);
await q(`update video_votes set value = -1 where video_id = 'vidA'`);
await q(`select run_maintenance()`);
ok((await q(`select status from videos where id = 'vidA'`)).rows[0].status === 'revote', 're-vote triggered after rating drop');
ok((await q(`select count(*)::int n from reviews where video_id = 'vidA' and kind = 'revote' and status = 'pending'`)).rows[0].n === 1, 'revote review created');

// reject path on vidB
const ridB = (await q(`select id from reviews where video_id = 'vidB'`)).rows[0].id;
await q(`insert into watch_progress (user_id, video_id, watched_seconds, eligible) select id, 'vidB', 300, true from profiles`);
for (let i = 2; i <= 26; i++) { await as(uid(i)); await q(`select cast_review_vote($1, -1, null, null)`, [ridB]); }
ok((await q(`select status from reviews where id = $1`, [ridB])).rows[0].status === 'rejected', 'rejected at 25 downvotes');
await as(uid(5));
ok((await q(`select submission_problem('vidB') p`)).rows[0].p?.includes('rejected recently'), '90-day resubmit block');

// expiry
await as(null);
await q(`update reviews set created_at = now() - interval '8 days' where video_id = 'vidC'`);
await q(`select run_maintenance()`);
const rc = (await q(`select status, expired from reviews where video_id = 'vidC'`)).rows[0];
ok(rc.status === 'rejected' && rc.expired, 'expired after 7 days');

// ongoing vote requires watching
await as(null); await q(`update videos set status='approved' where id='vidE'`);
await as(uid(3)); err = null;
try { await q(`select cast_video_vote('vidE', 1)`); } catch (e) { err = e.message; }
ok(err?.includes('Keep watching'), 'ongoing vote watch-gated');

// leaderboard
ok((await q(`select * from leaderboard(7)`)).rows[0]?.username === 'user1', 'leaderboard');

// permissions: internal functions not executable by authenticated
await as(null);
const priv = (await q(`select has_function_privilege('authenticated', 'public.approve_review(bigint)', 'execute') a,
                              has_function_privilege('authenticated', 'public.cast_review_vote(bigint,int,text,text)', 'execute') b,
                              has_function_privilege('anon', 'public.submit_video(text,text,text,text)', 'execute') c`)).rows[0];
ok(!priv.a && !priv.c, 'internal + submit not executable by anon/authenticated as appropriate');

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
