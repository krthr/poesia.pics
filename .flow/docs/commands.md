# Application commands

## Contents

Read when adding or changing a command that runs through the application's `node ace` entrypoint.

- Add an operational, maintenance, import, export, or backfill command
- Accept positional arguments or named flags from scripts and CI
- Ask for confirmation or missing input during an interactive run
- Consume data-heavy command output from an AI agent or another program
- Use application models or injected services from a command
- Report a command failure correctly to the shell
- Test command inputs, prompts, output, and exit codes without spawning a process

## Recommended Defaults

- Scaffold an application command with `node ace make:command <name>`. Keep the generated command in `commands/`; application commands are discovered from that directory.
- Extend `BaseCommand` from `@adonisjs/core/ace`. Import `CommandOptions` from `@adonisjs/core/types/ace`. Do not add or import `@adonisjs/ace` directly in an AdonisJS application.
- Give every command a concise, colon-delimited `static commandName` and a useful `static description`.
- Define positional inputs with `@args.string` or `@args.spread`, and named inputs with `@flags.boolean`, `@flags.string`, `@flags.number`, or `@flags.array`. Use `declare` fields so class initialization does not overwrite hydrated values.
- Prefer args and flags for values automation must supply. Use prompts only for genuinely interactive input, confirmation, or choosing among discovered options.
- For every prompt, add a corresponding argument or flag whenever the answer has a command-line representation. Read the argument or flag first and prompt only when it is absent, so supplying all inputs lets the command run without human intervention.
- Leave `static options.startApp` unset for commands that only use the filesystem, network clients they construct explicitly, or other standalone code. Set it to `true` when the command needs application providers, container services, models, or framework-managed services.
- Keep straightforward command work in the command. Extract and inject a service only when it represents a genuine domain use case that is shared, has meaningful invariants, or deserves an independent boundary. Use `@inject()` on `run`, `prepare`, `interact`, or `completed` for that dependency.
- Write user-facing output with `this.logger` and structured terminal output with `this.ui`. These APIs integrate with Ace rendering and command tests.
- When a command prints many records or values, add a plain-text or `--json` output mode. Keep JSON output valid and free of headings, colors, progress indicators, or explanatory text so AI agents and scripts can parse stdout directly.
- Let unexpected errors throw. Ace records the error and exits with code `1`. When handling an expected failure without throwing, log the reason and set `this.exitCode = 1` explicitly.
- Keep normal commands finite. A successful command exits with code `0` unless the command changes `this.exitCode`.
- Test the command class with `ace.create(...)`. Switch Ace UI to raw mode, trap prompts before `exec()`, and assert the command's exit code and captured output.

## Valid Alternatives

- Use `prepare`, `interact`, `run`, and `completed` when separating setup, interaction, execution, and cleanup makes the command easier to reason about. A simple command usually needs only `run`.
- Mark an argument optional with `{ required: false }` and an optional TypeScript field. An `@args.spread` argument is valid for remaining positional values, but it must be the last argument.
- Give a flag an alias when it is stable and improves repeated terminal use. A camel-cased property such as `dryRun` is exposed as `--dry-run`.
- Set `allowUnknownFlags: true` only for a deliberate proxy or pass-through command that forwards unknown flags elsewhere.
- Set `staysAlive: true` only for a genuinely long-running command. When its work ends, call `await this.terminate()` so the application can shut down gracefully.
- Use `ace.exec(commandName, argv)` from `@adonisjs/core/services/ace` for tooling or command orchestration. Application controllers, listeners, and jobs should call the underlying service instead of executing the app's own command.
- Use `this.prompt.ask`, `secure`, `choice`, `multiple`, `confirm`, `toggle`, or `autocomplete` when that interaction is intrinsic to a human-run workflow.
- Prefer `--json` for structured records and a plain-text mode for one-value-per-line output that will be piped into another command.

## Avoid By Default

- Do not install Commander, Yargs, Inquirer, Enquirer, or another CLI framework for an application command — Ace already owns parsing, prompts, output, lifecycle, and tests.
- Do not manually register generated application commands in `adonisrc.ts` or construct an Ace `Kernel` — commands under `commands/` are discovered by the application.
- Do not edit `ace.js`. If the console process needs custom setup before Ace boots, put it in `bin/console.ts`.
- Do not use `console.log` for normal command output — it bypasses Ace's logger formatting and raw-mode test assertions.
- Do not call `process.exit()` or terminate the application directly — return from the command, throw an error, set `this.exitCode`, or call `this.terminate()` for a `staysAlive` command.
- Do not set `startApp: true` on every command. Boot the application only when the command needs application resources.
- Do not make a prompt the only way to provide a value. A command must have an args-and-flags path for unattended execution, including a deliberate confirmation bypass such as `--force` where appropriate.
- Do not make tables, colors, spinners, or prose the only representation of substantial output. Provide plain text or JSON for non-human consumers.
- Do not create a service merely to move the command body elsewhere. Keep one-off orchestration in the command; delegate only genuine domain abstractions.
- Do not enable unknown flags merely to silence input errors. Unknown flags should normally fail fast as typos.

## Invalid Patterns

- Do not invent decorators such as `@arg`, `@option`, or `@command` — use the exported `args` and `flags` decorators plus the command's static properties.
- Do not place a required positional argument after an optional argument, or any argument after `@args.spread` — positional parsing would be ambiguous.
- Do not declare an optional input as a required TypeScript property. Keep `{ required: false }` and `declare value?: string` aligned.
- Do not assume an omitted boolean flag is `false`. It is `undefined` unless the decorator defines a default; test truthiness or provide a default intentionally.
- Do not return `1` from `run()` expecting a failing process. Return values become `command.result`; set `this.exitCode = 1` or throw.
- Do not assume `this.logger.error(...)` changes the exit code. Logging and process status are separate.
- Do not catch an unexpected error, log it, and return successfully. Re-throw it, or assign both `this.error` and a non-zero `this.exitCode` when intentionally taking ownership of error reporting.
- Do not make a normal command `staysAlive` to wait for an unfinished promise. Await its work inside the lifecycle method.

## Recipes

### Scaffold an application command

Use a descriptive PascalCase or snake_case name. The generator derives the class, filename, and colon-delimited terminal name.

```bash
node ace make:command GenerateReports
# CREATE: commands/generate_reports.ts
```

### Define typed, scriptable inputs

This command can run unattended because its required values are supplied as an argument and flags. `startApp` is enabled because report generation is a genuine domain workflow that uses application resources.

```ts title="commands/generate_reports.ts"
import { inject } from '@adonisjs/core'
import { args, BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import ReportGenerator from '#services/report_generator'

export default class GenerateReports extends BaseCommand {
  static commandName = 'generate:reports'
  static description = 'Generate an account activity report'
  static options: CommandOptions = { startApp: true }

  @args.string({ description: 'Account ID to include in the report' })
  declare accountId: string

  @flags.string({ description: 'Output format', default: 'csv', alias: 'f' })
  declare format: string

  @flags.boolean({ description: 'Replace an existing report' })
  declare force?: boolean

  @inject()
  async run(reportGenerator: ReportGenerator) {
    const report = await reportGenerator.generate({
      accountId: this.accountId,
      format: this.format,
      overwrite: this.force === true,
    })

    this.logger.success(`Report written to ${report.path}`)
  }
}
```

```bash
node ace generate:reports 42 --format=json --force
```

### Confirm destructive work without blocking automation

Keep the confirmation in `interact` and expose `--force` for an explicitly unattended run. Apply the same pattern to value prompts: use the matching flag when present and prompt only when it is absent. If the user cancels, return successfully without performing the work.

```ts title="commands/purge_expired_sessions.ts"
import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import Session from '#models/session'

export default class PurgeExpiredSessions extends BaseCommand {
  static commandName = 'sessions:purge'
  static description = 'Delete expired sessions'
  static options: CommandOptions = { startApp: true }

  @flags.boolean({ description: 'Skip the confirmation prompt' })
  declare force?: boolean

  #confirmed = false

  async interact() {
    this.#confirmed =
      this.force === true || (await this.prompt.confirm('Delete all expired sessions?'))
  }

  async run() {
    if (!this.#confirmed) {
      this.logger.info('Cancelled')
      return
    }

    const deleted = await Session.query().where('expiresAt', '<', new Date()).delete()
    this.logger.success(`Deleted ${deleted} expired sessions`)
  }
}
```

### Offer JSON for data-heavy output

Keep the human-readable output as the default when useful, but add `--json` when the command returns substantial structured data. In JSON mode, write only the JSON document to stdout.

```ts title="commands/list_failed_jobs.ts"
import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import FailedJob from '#models/failed_job'

export default class ListFailedJobs extends BaseCommand {
  static commandName = 'jobs:list-failed'
  static description = 'List failed background jobs'
  static options: CommandOptions = { startApp: true }

  @flags.boolean({ description: 'Print the result as JSON' })
  declare json?: boolean

  async run() {
    const jobs = await FailedJob.query().orderBy('failedAt', 'desc')

    if (this.json) {
      this.logger.log(JSON.stringify(jobs.map((job) => job.serialize())))
      return
    }

    for (const job of jobs) {
      this.logger.info(`${job.id}  ${job.name}  ${job.failedAt.toISO()}`)
    }
  }
}
```

```bash
node ace jobs:list-failed --json
```

### Report an expected failure to the shell

Throw unexpected exceptions. For an expected user-facing failure that the command handles itself, set a non-zero exit code in addition to logging the reason.

```ts title="commands/import_accounts.ts"
async run() {
  const source = await this.findSource()

  if (!source) {
    this.logger.error(`Import source ${this.sourceName} does not exist`)
    this.exitCode = 1
    return
  }

  await this.importSource(source)
  this.logger.success('Accounts imported')
}
```

### Test inputs, prompts, output, and failure status

Raw mode keeps terminal output in memory. Pass the same argv fragments a user would type, and trap every prompt before calling `exec()`.

```ts title="tests/unit/commands/purge_expired_sessions.spec.ts"
import { test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import ImportAccounts from '#commands/import_accounts'
import PurgeExpiredSessions from '#commands/purge_expired_sessions'

test.group('Command sessions:purge', (group) => {
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('purges sessions after confirmation', async () => {
    const command = await ace.create(PurgeExpiredSessions, [])
    command.prompt.trap('Delete all expired sessions?').accept()

    await command.exec()

    command.assertSucceeded()
    command.assertLogMatches(/Deleted \d+ expired sessions/)
  })

  test('can run unattended', async () => {
    const command = await ace.create(PurgeExpiredSessions, ['--force'])
    await command.exec()

    command.assertSucceeded()
  })

  test('reports a failure to the shell', async () => {
    const command = await ace.create(ImportAccounts, ['missing-source'])
    await command.exec()

    command.assertFailed()
    command.assertExitCode(1)
  })
})
```
