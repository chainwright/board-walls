# Can one board read another's minutes?

Two made-up nonprofit boards share one Postgres database. Chairs, directors, staff, a coach, someone who left and someone holding the server key all try things they shouldn't be able to do. Try it in the browser: https://automate-ai.live/board-walls/

```
npm install
npm test
```

```
101 of 101 as expected (84 must be stopped, 17 must work), 11 tables swept, 6 refusals compared, 16 ways to become somebody else tried, 0 open
```

## What's here

- `walls.sql` has the tables and every rule. It's written for Supabase and uses its `auth.uid()` and `auth.jwt()`.
- `attempts.mjs` is the list of attempts, each one a sentence and the SQL behind it. This is the file to argue about with the people who run the boards.
- `stub.sql` stands in for the parts Supabase gives you, so the test runs without an account.

A table added next month is checked too. The test looks at every table in the schema, and one without rules fails it.

## Keeping boards apart was the easy half

The first version already did that. These got through anyway:

- Staff could swap the text of the minutes while the chair was reading them, and she'd approve words she never saw. `approve_minutes` now takes the text she read.
- A chair could add a second account as a director, vote with it and remove it. Who may vote is now settled when the motion is filed.
- Someone could vote and step aside in the same instant, and both were saved.
- The page runs Postgres under the owner's login, and one statement typed into it could turn back into the owner and read both boards. `stub.sql` closes that, and the test tries 16 ways. In your own app, check which login it connects with.
- A refusal gave things away. An outsider got one error for a made-up motion and another for a real open one, so she could tell which exist. Now both get the same answer.

## Does the test notice a missing rule?

`npm run break` takes the rules out one at a time and runs everything again, in about a minute. Of 99, the attempts notice 84 at once. The other 15 stand behind a second rule, and the attempts notice those when both are gone.

Two requests at the same moment need a real server. Give `race.mjs` an empty database:

```
DATABASE_URL=postgres://... node race.mjs
```

## Limits

The two boards are invented and the schema is small. It covers rows in Postgres, not file storage, email or backups. It isn't a replacement for an outside security review.

MIT
