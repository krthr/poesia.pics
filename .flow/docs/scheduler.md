# Scheduled tasks

`@outloud/adonis-scheduler` is not installed in this app.

Do not implement recurring application work with `node-cron`, `setInterval`, a controller request, or a hand-written long-running Ace command.

Install the scheduler with the app's package manager:

```bash
npm install @outloud/adonis-scheduler
```

Run its configure hook:

```bash
node ace configure @outloud/adonis-scheduler
```

This registers the provider and commands, creates `config/scheduler.ts`, and defines `SCHEDULER_HTTP_SERVER` in the environment files. Inspect those generated files instead of inventing configuration options.

Then re-run:

```bash
npx @adonisplus/flow install
```

After that, read the real `scheduler.md` emitted by Flow before defining tasks or choosing how the scheduler process runs.
