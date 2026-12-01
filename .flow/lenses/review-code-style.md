# Review lens: Code style

## Scope

- **Rules** Whether changed code breaks a rule of the code-style harness doc.

## Method

**Harness docs.** Open `AGENTS.md` or `CLAUDE.md` in the project root. Find the `[AdonisJS Harness Docs Index]` block. Join its `root:` field to the absolute path of the project root. Each `<harness>/...` path starts at that directory. If the block is missing, say that the AdonisJS harness is not installed, and stop.

Read `<harness>/code-style.md`. Its rules are the rules of this lens.

Start at each line that the change adds or changes, in any file.
Read the code around a changed line when a rule of the doc needs it, such as the whole function of a changed line.

## Threshold

Report a finding when changed code breaks a rule as the rule is written.

Do not report:

- a choice that the harness doc lists under Valid Alternatives

## Reporting

- Name the code and the rule that it breaks, in the words of the doc. State the change that the rule asks for.
- State what the defect costs, and when it happens.
- When several changed places break the same rule, report it once, and name each one.
