# Server-Sent Events with Transmit

`@adonisjs/transmit` is not installed in this app.

Do not build one-way live updates with polling, a hand-written SSE endpoint, WebSockets, or `@boringnode/transmit` directly.

Confirm that the feature needs ephemeral server-to-browser updates. Transmit does not provide client-to-server messaging, durable delivery, replay, acknowledgements, or an offline queue.

Then install Transmit with the app's package manager:

```bash
npm install @adonisjs/transmit
```

Configure the package:

```bash
node ace configure @adonisjs/transmit
```

This publishes `config/transmit.ts` and registers the service provider. If the browser will use the official client, also follow `transmit-client.md`.

Then re-run:

```bash
npx @adonisplus/flow install
```

After that, read the real `transmit.md` emitted by Flow. Its first step is to inspect `config/transmit.ts` before registering routes or changing transport behavior.
