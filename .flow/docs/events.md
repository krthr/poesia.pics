# Events

## Contents

Read when a completed state change should notify independent parts of the application.

- Notify independent parts of the app after a business fact has occurred
- Add another reaction without coupling its producer to the new behavior
- Keep required workflow steps synchronous and move durable work to a queue
- Decide whether the producer should wait for reactions to finish
- Verify that a producer announced the expected fact without running its reactions

## Recommended Defaults

- Use an event for independent reactions to something that has already happened. Keep required, ordered business steps in the controller or service that owns the workflow.
- Use a queue when the work needs durability, retries, scheduling, or execution outside the current process. Events are in-process and are not persisted.
- Scaffold application events via `node ace make:event <name>`. Keep one default-exported class per file at `app/events/<name>.ts`.
- Name events in the past tense after the fact they represent: `UserRegistered`, `OrderShipped`, `InvoicePaid`.
- Extend `BaseEvent` from `@adonisjs/core/events`. Keep the event class as a data container; expose its typed payload through public constructor parameters.
- Import application event classes from `#generated/events`. Dispatch with `await events.<Event>.dispatch(...constructorArgs)`.
- Dispatch only after the state change represented by the event has succeeded. When the state change runs in a transaction, dispatch after the transaction commits.
- Await dispatch by default. Listeners for the event run concurrently, and the promise resolves after they finish.
- Scaffold listener classes via `node ace make:listener <name>`. Keep one default-exported class per file at `app/listeners/<name>.ts`.
- Name a listener after the action it performs: `SendVerificationEmail`, `ProvisionAccount`, `RecordShipmentMetric`.
- Put listener work in `handle(event)`. Import the event type directly from `#events/<name>` inside the listener.
- Add `@inject()` to a listener class when it needs injected services. Listener classes registered through the generated listener barrel are constructed by the container.
- Register listeners once in `start/events.ts`. Create the preload with `node ace make:preload events` when it does not exist.
- Import events and listeners from `#generated/events` and `#generated/listeners` in the preload. Use `emitter.on(event, [listener])` for one listener and `emitter.listen(event, [listeners])` for several.
- Fake only the event under test with `using fakeEmitter = emitter.fake([events.<Event>])`. Exercise the producer, then assert the event and payload through the returned buffer.

## Valid Alternatives

- Use a string event when consuming an event declared by AdonisJS or an installed package. Keep the package's exact event name and payload contract; do not recreate it as an application event class.
- Use an inline callback when the reaction is genuinely tiny and local to `start/events.ts`. Use a listener class once it has dependencies, branching, or meaningful behavior.
- Dispatch without awaiting only when the caller intentionally must not wait and the application has an explicit error policy for detached listeners. Prefix the promise with `void` and register `emitter.onError(...)` once.
- Use `emitter.onError(...)` when listener failures should be centrally reported and absorbed. Once registered, listener failures no longer reject an awaited dispatch.

## Avoid By Default

- Do not define application-owned string events plus `EventsList` augmentation — use a generated class event.
- Do not call `emitter.emit(...)` for an application class event — call `events.<Event>.dispatch(...)` so constructor arguments define the payload.
- Do not put substantial work in an inline listener — generate a listener class.
- Do not use listener registration order to sequence a workflow. Normal listeners run concurrently; keep ordered steps in the owning controller or service.
- Do not detach dispatch merely to shorten request time. Move slow or failure-sensitive work to a queue.
- Do not fake every event when the test targets one producer — pass the event class to `emitter.fake([...])` so unrelated events keep their normal behavior.

## Invalid Patterns

- Do not register listeners inside controllers, services, jobs, or request handlers — every invocation adds another listener. Register once in `start/events.ts`.
- Do not dispatch before the represented state exists or before its transaction commits — listeners may observe state that later rolls back.
- Do not assume an event survives process termination or is retried after failure — use a queue for those guarantees.
- Do not leave a dispatch promise accidentally floating — `await` it, or mark intentional detachment with `void` and an error policy.
- Do not edit `#generated/events` or `#generated/listeners` files — change `app/events/` or `app/listeners/`, then run `node ace codegen` when the development server is not running.

## Recipes

### Scaffold and define a class event

```bash
node ace make:event order_shipped
# CREATE: app/events/order_shipped.ts
```

```ts title="app/events/order_shipped.ts"
import { BaseEvent } from '@adonisjs/core/events'
import Order from '#models/order'

export default class OrderShipped extends BaseEvent {
  constructor(public order: Order) {
    super()
  }
}
```

### Scaffold and define an injected listener

```bash
node ace make:listener send_shipment_notification
# CREATE: app/listeners/send_shipment_notification.ts
```

```ts title="app/listeners/send_shipment_notification.ts"
import { inject } from '@adonisjs/core'
import type OrderShipped from '#events/order_shipped'
import ShipmentNotifier from '#services/shipment_notifier'

@inject()
export default class SendShipmentNotification {
  #notifier: ShipmentNotifier

  constructor(notifier: ShipmentNotifier) {
    this.#notifier = notifier
  }

  async handle(event: OrderShipped) {
    await this.#notifier.sendFor(event.order)
  }
}
```

### Register one listener

```ts title="start/events.ts"
import emitter from '@adonisjs/core/services/emitter'
import { events } from '#generated/events'
import { listeners } from '#generated/listeners'

emitter.on(events.OrderShipped, [listeners.SendShipmentNotification])
```

### Register several listeners

Listeners registered for the same event execute concurrently.

```ts title="start/events.ts"
import emitter from '@adonisjs/core/services/emitter'
import { events } from '#generated/events'
import { listeners } from '#generated/listeners'

emitter.listen(events.OrderShipped, [
  listeners.SendShipmentNotification,
  listeners.RecordShipmentMetric,
])
```

### Dispatch after the state change succeeds

```ts title="app/services/order_shipping_service.ts"
import { events } from '#generated/events'
import Order from '#models/order'

export default class OrderShippingService {
  async ship(order: Order) {
    order.status = 'shipped'
    await order.save()

    await events.OrderShipped.dispatch(order)
    return order
  }
}
```

### Report detached listener failures

Registering `onError` absorbs listener failures for all events, including awaited dispatches. Use it only when that is the application's intended error policy.

```ts title="start/events.ts"
import emitter from '@adonisjs/core/services/emitter'
import logger from '@adonisjs/core/services/logger'

emitter.onError((event, error) => {
  const eventName = typeof event === 'function' ? event.name : String(event)
  logger.error({ err: error, event: eventName }, 'Event listener failed')
})
```

```ts title="app/services/order_shipping_service.ts"
import { events } from '#generated/events'

void events.OrderShipped.dispatch(order)
```

### Fake an event and assert its payload

Faking an event records dispatches and prevents that event's real listeners from running.

```ts title="tests/unit/services/order_shipping_service.spec.ts"
import { test } from '@japa/runner'
import emitter from '@adonisjs/core/services/emitter'
import testUtils from '@adonisjs/core/services/test_utils'
import { events } from '#generated/events'
import { OrderFactory } from '#database/factories/order_factory'
import OrderShippingService from '#services/order_shipping_service'

test.group('Order shipping service', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('dispatches OrderShipped after shipping the order', async () => {
    using fakeEmitter = emitter.fake([events.OrderShipped])
    const order = await OrderFactory.create()

    await new OrderShippingService().ship(order)

    fakeEmitter.assertEmitted(events.OrderShipped, ({ data }) => {
      return data.order.id === order.id
    })
  })
})
```
