# URL Builder

## Contents

Read when code needs to generate an internal app URL from a named route.

- Generate a stable internal URL without hardcoding its path
- Include dynamic route parameters or query-string state in a link
- Link to a named route from an Edge template
- Issue a tamper-evident URL for a temporary or privileged action
- Redirect or navigate with the stack-specific helper instead of returning a URL

## Recommended Defaults

- Generate internal app URLs from named routes. Do not hardcode paths that already have route names.
- Import `urlFor` from `@adonisjs/core/services/url_builder` in backend code outside templates and redirect chains.
- Use object params (`{ id: post.id }`) by default so generated URLs stay readable when routes have multiple params.
- Pass an empty params array (`[]`) when a route has no params and the call needs the third options argument.
- Add query strings via the third options argument: `{ qs: { ... } }`.
- Use Edge's `urlFor(...)` helper for links inside Edge templates.
- Use the Hypermedia starter kit's `@link` component when building ordinary route links in Hypermedia views.
- Redirect to internal named routes via `response.redirect().toRoute(name, params, options?)`. Do not build a URL string first.
- In Inertia React and Vue pages, use the Adonis Inertia `Link` / `Form` route props for ordinary navigation and form submission.
- Generate signed URLs only in backend code with `signedUrlFor(...)`.
- Add `prefixUrl` when a signed URL leaves the app boundary, such as email, SMS, or external notifications.
- Set `expiresIn` on signed URLs that should stop working after a time window.
- Verify signed URLs in the target route with `request.hasValidSignature()` before trusting query-string data carried by the URL.
- Run `node ace list:routes` when a route name or param name is unclear.

## Valid Alternatives

- Use array params (`[post.id]`) when a short route has a single obvious param.
- Use frontend `urlFor(...)` from `~/client` inside Inertia pages when an element needs an `href` string instead of `route` / `routeParams`.

## Avoid By Default

- Do not hardcode internal links (`'/posts/' + id`) — use `urlFor('posts.show', { id })`.
- Do not use array params for multi-param routes (`[post.id, comment.id]`) unless positional order is clearer than names — use object params (`{ postId: post.id, id: comment.id }`).
- Do not build a URL with `urlFor(...)` just to redirect to an internal route — use `response.redirect().toRoute(...)`.
- Do not use frontend `urlFor(...)` for ordinary Inertia navigation when `<Link route="...">` or `<Form route="...">` fits.
- Do not generate signed URLs in frontend code — use `signedUrlFor(...)` in backend code and pass the URL to the page as a prop.
- Do not send relative signed URLs in emails or external notifications — use the `prefixUrl` option of `signedUrlFor(...)`.
- Do not read `request.qs()` in a signed-link route before the signature check — use `request.hasValidSignature()` first and reject the request when it returns `false`.

## Invalid Patterns

- Do not import backend `@adonisjs/core/services/url_builder` from Inertia frontend code — import frontend `urlFor` from `~/client`.
- Do not pass query strings as route params — use the third options argument with `qs`.
- Do not call `request.hasValidSignature` without invoking it — use `request.hasValidSignature()`.
- Do not expose every backend route to the frontend bundle when route filtering is required — configure `generateRegistry({ exclude: [...] })` in `adonisrc.ts`.

## Recipes

### Generate a backend URL from a named route

```ts title="app/controllers/posts_controller.ts"
import { urlFor } from '@adonisjs/core/services/url_builder'
import Post from '#models/post'
import type { HttpContext } from '@adonisjs/core/http'

export default class PostsController {
  async show({ params }: HttpContext) {
    const post = await Post.findOrFail(params.id)

    return {
      post: post.serialize(),
      url: urlFor('posts.show', { id: post.id }),
    }
  }
}
```

### Generate a URL with query strings

```ts title="app/controllers/published_posts_controller.ts"
import { urlFor } from '@adonisjs/core/services/url_builder'

export default class PublishedPostsController {
  index() {
    return {
      url: urlFor('posts.index', [], {
        qs: {
          filters: {
            status: 'published',
          },
          page: 2,
        },
      }),
    }
  }
}
```

### Build an Edge link

```edge title="resources/views/posts/index.edge"
<a href="{{ urlFor('posts.show', { id: post.id }) }}">
  View post
</a>
```

### Build a Hypermedia link with `@link`

```edge title="resources/views/posts/index.edge"
@link({ route: 'posts.show', routeParams: { id: post.id } })
  View post
@end
```

### Redirect to an internal named route

```ts title="app/controllers/posts_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'
import Post from '#models/post'
import { createPostValidator } from '#validators/post'

export default class PostsController {
  async store({ request, response, session }: HttpContext) {
    const payload = await request.validateUsing(createPostValidator)
    const post = await Post.create(payload)

    session.flash('success', `Post "${post.title}" created`)
    return response.redirect().toRoute('posts.show', { id: post.id })
  }
}
```

### Build an Inertia React link with route props

```tsx title="inertia/pages/posts/index.tsx"
import { Link } from '@adonisjs/inertia/react'

export default function PostsIndex({ posts }) {
  return posts.map((post) => (
    <Link key={post.id} route="posts.show" routeParams={{ id: post.id }}>
      {post.title}
    </Link>
  ))
}
```

### Build an Inertia React link with a query string

Use `href` plus frontend `urlFor(...)` when the URL needs query-string values.

```tsx title="inertia/pages/posts/index.tsx"
import { Link } from '@adonisjs/inertia/react'
import { urlFor } from '~/client'

export default function PostsIndex() {
  return (
    <Link href={urlFor('posts.index', [], { qs: { page: 2 } })}>
      Next page
    </Link>
  )
}
```

### Build an Inertia Vue link with route props

```vue title="inertia/pages/posts/index.vue"
<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'

defineProps<{
  posts: Array<{ id: number; title: string }>
}>()
</script>

<template>
  <Link
    v-for="post in posts"
    :key="post.id"
    route="posts.show"
    :params="{ id: post.id }"
  >
    {{ post.title }}
  </Link>
</template>
```

### Generate a signed URL for an email

```ts title="app/mails/newsletter_mail.ts"
import { BaseMail } from '@adonisjs/mail'
import User from '#models/user'
import { appUrl } from '#config/app'
import { signedUrlFor } from '@adonisjs/core/services/url_builder'

export default class NewsletterMail extends BaseMail {
  subject = 'Weekly newsletter'
  #user: User

  constructor(user: User) {
    super()
    this.#user = user
  }

  prepare() {
    const unsubscribeUrl = signedUrlFor('newsletter.unsubscribe', [], {
      qs: { email: this.#user.email },
      expiresIn: '30 days',
      prefixUrl: appUrl,
    })

    this.message.to(this.#user.email).htmlView('emails/newsletter', {
      user: this.#user,
      unsubscribeUrl,
    })
  }
}
```

### Verify a signed URL

```ts title="app/controllers/newsletter_controller.ts"
import type { HttpContext } from '@adonisjs/core/http'

export default class NewsletterController {
  async unsubscribe({ request, response }: HttpContext) {
    if (!request.hasValidSignature()) {
      response.status(400)
      return 'Invalid or expired unsubscribe link'
    }

    const email = request.qs().email
    // Process unsubscribe request.
  }
}
```

### Exclude internal routes from the frontend URL builder

```ts title="adonisrc.ts"
import { defineConfig } from '@adonisjs/core/app'
import { generateRegistry } from '@adonisjs/assembler/hooks'

export default defineConfig({
  init: [
    generateRegistry({
      exclude: ['admin.*', /^api\.internal\./],
    }),
  ],
})
```
