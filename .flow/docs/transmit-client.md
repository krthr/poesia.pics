# Transmit Browser Client

`@adonisjs/transmit-client` is not installed in this app or frontend workspace.

Do not connect to an AdonisJS Transmit server with native `EventSource`, direct calls to `__transmit/*`, a hand-written reconnection wrapper, or `@boringnode/transmit`.

Ensure the AdonisJS server uses `@adonisjs/transmit`. If `transmit.md` also reports that its server package is missing, install and configure the server package first.

Then install the client in the workspace that owns the browser code:

```bash
npm install @adonisjs/transmit-client
```

The browser client has no Ace configure hook.

Then re-run Flow from the AdonisJS app:

```bash
npx @adonisplus/flow install
```

After that, read the real `transmit-client.md` emitted for the app's frontend stack. It defines the shared-client and component-lifecycle path.
