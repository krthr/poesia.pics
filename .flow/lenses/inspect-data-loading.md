# Inspection lens: Data loading

## Scope

- **Duplicate** Whether two data calls of the entry point get the same data with the same filter.
- **Refetch** Whether a data call gets data that an earlier data call of the entry point already keeps, for example in a property of `ctx`, in `auth.user`, in a variable, or in a relation on a model.
- **Overfetch** Whether a data call gets more rows than the code needs, for example when the code filters or picks the rows after the query, in place of the query. Columns that no code reads are not overfetch.
- **Per row** Whether a data call runs once for each item of a loop. The loop can hide in a transformer, a model hook or a policy, because each one runs once for each row.

## Method

**Harness docs.** Open `AGENTS.md` or `CLAUDE.md` in the project root. Find the `[AdonisJS Harness Docs Index]` block. Join its `root:` field to the absolute path of the project root. Each `<harness>/...` path starts at that directory. If the block is missing, say that the AdonisJS harness is not installed, and stop.

The request gives the plan of one entry point: its steps, in the order in which they run. A step of a route is a middleware, the controller, or the render of a page. A step of a command or a job is one of its methods. A step is one method of one file. Do not inspect the other methods of the file. Do not inspect the steps in `skipped`.

A data call reads data from a database, a cache, a file or an outside service, such as an HTTP API. A rule of a validator that queries the database, such as `exists` or `unique`, is a data call. A call that only reads data in memory is not a data call. A write is not a data call, but a write changes the data that a later data call gets.

Start at the method of each step. Follow each call into the code that it calls: services, model methods, validators, policies, transformers and the props of a page. Do not guess what a call does from its name. When the app calls a package, read the code of the package only to learn if the call reads data or uses data in memory. Do not inspect the package further. For each data call, record:

- **Where:** the `file:line`, and the calls that led to it.
- **What:** the data, its filter, and the relations that it loads.
- **Kept in:** where the result goes.
- **Runs:** once, once for each item of a loop, or only when a condition is true. Give the condition.
- **Used:** the rows that later code reads from the result.

Put the data calls in one list, in the order of the steps.

For each problem, read the harness docs that give the query or the place of the data that fits, such as `<harness>/model-relationships.md`, `<harness>/query-builder.md` and `<harness>/http-context.md`, and each app doc in the index.

## Threshold

Report a finding when the list shows a problem of the Scope. Trace each finding to the data calls that show it. A data call that runs only on a condition is a finding too. State the condition.

Do not report:

- two data calls that get the same rows with a different lock, or inside and outside a transaction
- a data call again after a write that changes its data
- a choice that a harness doc lists under Valid Alternatives

## Reporting

- Name the problem, the data call and the `file:line`, and the earlier data call for a duplicate or a refetch. State how its cost grows, and when it happens.
- State the fix. When a harness doc gives the query or the place of the data that fits, give that. Name the doc. When the fix breaks a rule of a harness doc, do not give it. Find a fix that follows the docs. When no harness doc covers the data call, such as a call to an outside API, state the fix in the finding.
- When several data calls have the same problem, report it once, and name each one.
