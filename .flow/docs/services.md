# Services

## Contents

Read when business logic is becoming too dense for its controller, job, model method, or route handler.

- Decide whether a multi-step business process deserves its own abstraction
- Keep a small framework operation inline instead of wrapping it unnecessarily
- Extract reusable domain work under a name the product already uses
- Inject that domain process into a controller, job, or other consumer
- Keep HTTP transport and response concerns outside reusable business logic

## Recommended Defaults

- Keep work inline in the calling action by default. Validation, model writes, file / storage touches, mail send, redirects all stay in the controller, job, or model method that owns the step.
- When AdonisJS exposes a few-liner API — call it directly from the action. `request.validateUsing(<validator>)`, `MultipartFile.moveToDisk`, `drive.use().delete`, `Hash.make`, `mail.send`, `auth.use(...).attempt`, `session.flash`, `response.redirect()` are designed to read clean inside an action. Inlining the same one-liner across multiple controllers is not duplication worth abstracting — the framework is the abstraction.
- Extract a service only when the logic is dense and encapsulates a real business domain — multi-step workflows with invariants, cross-model coordination with business rules, processes a domain expert would name (subscription renewal, invoice settlement, post moderation, onboarding, refund processing).
- Apply the **naming test** before scaffolding. Would the service's name mean something in the product, or only in the codebase? Names that pass — `SubscriptionRenewalService`, `InvoiceSettlementService`, `OnboardingService`. Names that fail — `AccountAvatarService`, `UserProfileService`, `PostCardService`. A `<Resource>Service` name with no business verb is a sign the controller and model should own the work.
- Scaffold via `node ace make:service <name>`. One service class per file at `app/services/<name>_service.ts`, default-exported `<Name>Service`.
- Name service methods after the domain steps they encapsulate (`renew(subscription)`, `settle(invoice)`, `moderate(post)`) — not after plumbing verbs (`saveAndNotify`, `processData`, `handle`).
- Pass models, validated payloads, and other rich server values into service methods. Services read model properties directly on the server. Return models, value objects, or domain results.
- Inject a service into a controller via class-level `@inject()` when several actions need it; method-level `@inject()` when only one does. See `<harness>/controllers.md` for the injection patterns.

## Valid Alternatives

- Add a method on the model when the logic works only on that model's own state (`post.publish()`, `subscription.markPaid()`). Models own their own invariants; reach for a service when the workflow spans multiple models or coordinates external systems.
- Reuse an existing service rather than introducing a new one when a new action fits an existing domain workflow.

## Avoid By Default

- Do not scaffold a service whose name only makes sense inside the codebase — `AccountAvatarService`, `UserProfileService`, `PostCardService`. Use the resource's controller action and model methods for that work.
- Do not introduce a service to share a single framework one-liner across controllers. Use the one-liner in each action — `await avatar.moveToDisk(key)` in two actions is not duplication.
- Do not wrap an entire controller action body in a service method that the action simply forwards to. Use the service for the domain step only; keep validation, flash, and redirect in the action.
- Do not pass `HttpContext`, `request`, or `response` into a service. Services are HTTP-agnostic. Use method arguments for the loaded model or validated payload — `renew(subscription)`.
- Do not call `session.flash` or `response.redirect()` inside a service. Use them in the controller action after the service returns.
- Do not pre-create empty services in anticipation of future complexity. Use inline code in the action until the domain logic earns the file.

## Invalid Patterns

- Do not place service files outside `app/services/` — breaks the Ace generator and the `#services/*` import alias.
- Do not export anything other than the service class from a service file. Use project-root `types/` for types.
- Do not extract reusable code to helper functions in the service file. Use private (JavaScript `#`) or `protected` methods on the service.
- Do not declare per-request state on a service instance. Services resolve through the container. Use method arguments for per-request values.
- Do not diverge from the `<name>_service.ts` + `<Name>Service` convention — use `make:service`.

## Recipes

### Action with storage side-effects (no service)

Every step is a framework one-liner; the action owns its own work.

```ts title="app/controllers/account_avatars_controller.ts"
import drive from '@adonisjs/drive/services/main'
import type { HttpContext } from '@adonisjs/core/http'
import { updateAvatarValidator } from '#validators/account_avatar'

export default class AccountAvatarsController {
  async update({ request, response, session, auth }: HttpContext) {
    const { avatar } = await request.validateUsing(updateAvatarValidator)
    const user = auth.getUserOrFail()

    const key = `uploads/avatars/${user.id}.${avatar.extname}`
    await avatar.moveToDisk(key)
    if (user.avatarKey) await drive.use().delete(user.avatarKey)
    user.avatarKey = key
    await user.save()

    session.flash('success', 'Avatar updated')
    return response.redirect().toRoute('account.show')
  }
}
```

### Scaffold a service

```bash
node ace make:service invitation_acceptance
# CREATE: app/services/invitation_acceptance_service.ts
```

### A service that encapsulates a business workflow

Accepting a team invitation marks the invitation accepted, creates the membership, and notifies the new member — a multi-step process with an invariant (no membership without an accepted invitation, so both writes run in one transaction). The service owns the sequence; the controller hands over the invitation and the user and consumes the membership.

```ts title="app/services/invitation_acceptance_service.ts"
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import mail from '@adonisjs/mail/services/main'
import type User from '#models/user'
import type Invitation from '#models/invitation'
import Membership from '#models/membership'
import TeamJoinedNotification from '#mails/team_joined_notification'

export default class InvitationAcceptanceService {
  async accept(invitation: Invitation, user: User) {
    const membership = await db.transaction(async (trx) => {
      invitation.useTransaction(trx)
      invitation.acceptedAt = DateTime.now()
      await invitation.save()

      return Membership.create(
        { teamId: invitation.teamId, userId: user.id, role: invitation.role },
        { client: trx }
      )
    })

    await mail.sendLater(new TeamJoinedNotification(user, membership))
    return membership
  }
}
```

### Inject a service from a controller

The controller hands over the invitation and the user and surfaces the outcome.

```ts title="app/controllers/invitation_acceptances_controller.ts"
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import Invitation from '#models/invitation'
import InvitationAcceptanceService from '#services/invitation_acceptance_service'

export default class InvitationAcceptancesController {
  @inject()
  async store(
    { params, response, session, auth }: HttpContext,
    invitationAcceptance: InvitationAcceptanceService
  ) {
    const invitation = await Invitation.findOrFail(params.id)
    const membership = await invitationAcceptance.accept(invitation, auth.user!)

    session.flash('success', 'You joined the team')
    return response.redirect().toRoute('teams.show', { id: membership.teamId })
  }
}
```
