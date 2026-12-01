# Review lens: CRUDDY controllers

## Scope

- **Rules** Whether a changed controller or route breaks a rule of the `flow-cruddy-controllers` skill (read `.claude/skills/flow-cruddy-controllers/SKILL.md` or `.agents/skills/flow-cruddy-controllers/SKILL.md` in full).

## Method

**Harness docs.** Open `AGENTS.md` or `CLAUDE.md` in the project root. Find the `[AdonisJS Harness Docs Index]` block. Join its `root:` field to the absolute path of the project root. Each `<harness>/...` path starts at that directory. If the block is missing, say that the AdonisJS harness is not installed, and stop.

Use the `flow-cruddy-controllers` skill (read `.claude/skills/flow-cruddy-controllers/SKILL.md` or `.agents/skills/flow-cruddy-controllers/SKILL.md` in full), and read each file that it points to, such as its references and its harness docs. Their rules are the rules of this lens. Do not write the hand back of the skill.

Start at each controller and each route that the change adds or modifies. Read them together with the other methods and routes of the same controller.

## Threshold

Report a finding when a changed controller or route breaks a rule as the rule is written.

Do not report:

- a choice that a harness doc lists under Valid Alternatives

## Reporting

- Name the controller or the route, and the rule that it breaks, in the words of the skill. State the change that the rule asks for, such as the controller and the method that the action moves to.
- State what the defect costs, and when it happens.
- When several changed controllers or routes break the same rule, report it once, and name each one.
