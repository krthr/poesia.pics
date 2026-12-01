# File Uploads

## Contents

Read when accepting uploaded files, storing them with Drive, persisting file keys, or generating file URLs from stored keys.

- Accept an uploaded file without trusting its name, size, or media type
- Store a validated upload on the app's configured disk
- Persist a stable storage key instead of a temporary URL
- Show a public file from its stored key
- Give an authorized user temporary access to a private file
- Prevent expiring private URLs from being stored as application data

## Recommended Defaults

- Validate uploaded files with `request.validateUsing(<validator>)`.
- Use `vine.file(...)` for a single file.
- Use `vine.array(vine.file(...))` only when the route accepts many files.
- Store uploaded files permanently with Drive.
- Generate a storage key before moving the file. Use a unique key, not the client filename.
- Persist only the file key in the database.
- Read the file key from the database whenever the app needs to render, return, or download the file.
- Use `moveToDisk(key)` on the validated `MultipartFile` for the standard upload path.
- Use `await drive.use().getUrl(key)` for public files.
- Use `await drive.use().getSignedUrl(key, { expiresIn: '...' })` for private files.
- Generate private signed URLs only when serving the file.
- Keep upload orchestration in the controller.
- Shape responses with transformers.
- When a model stores both ordinary fields and an uploaded file, separate the file from scalar payload data before model creation or update.

## Valid Alternatives

- Use `moveToDisk(key, '<disk>')` when the route must target a non-default disk explicitly.
- Use `drive.use('<disk>')` when URL generation or file access must target a non-default disk explicitly.
- Use direct uploads only when the task explicitly needs browser-to-cloud upload flow for large files.

## Avoid By Default

- Do not validate uploads inline with `request.file('field', { ... })` — use `request.validateUsing(<validator>)`.
- Do not keep files only in tmp storage — use `await file.moveToDisk(key)`.
- Do not use `file.clientName` as the storage key — use `` `<prefix>/${string.uuid()}.${file.extname}` ``.
- Do not save full public URLs in the database — use `user.avatarKey = key`.
- Do not save signed URLs in the database — use `await drive.use().getSignedUrl(key, { expiresIn: '30 mins' })` when serving the file.
- Do not generate signed URLs for private files during ordinary write flows that are only storing metadata — use `await drive.use().getSignedUrl(...)` in the read or serve action.
- Do not pass `MultipartFile` objects into `Model.create(...)` or `model.merge(...)` payloads — use `const { attachment, ...data } = await request.validateUsing(<validator>)` and pass `data`.

## Invalid Patterns

- Do not treat a private file like a public one with `getUrl(...)` — use `await getSignedUrl(...)`.
- Do not call `getSignedUrl(...)` without `await` — use `await getSignedUrl(...)`.
- Do not serve files from tmp paths, raw filesystem paths, or client filenames stored in the database — use `await drive.use().getUrl(key)` or `await drive.use().getSignedUrl(key, ...)` on the persisted key.

## Recipes

### Validate one uploaded file

```ts title="app/validators/profile.ts"
import vine from '@vinejs/vine'

export const updateAvatarValidator = vine.create({
  avatar: vine.file({
    size: '2mb',
    extnames: ['jpg', 'jpeg', 'png'],
  }),
})
```

### Upload a validated file and save its key

```ts title="app/controllers/profile_avatar_controller.ts"
import string from '@adonisjs/core/helpers/string'
import type { HttpContext } from '@adonisjs/core/http'
import { updateAvatarValidator } from '#validators/profile'

export default class ProfileAvatarController {
  async update({ request, auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const { avatar } = await request.validateUsing(updateAvatarValidator)

    const key = `avatars/${string.uuid()}.${avatar.extname}`

    await avatar.moveToDisk(key)

    user.avatarKey = key
    await user.save()

    return response.redirect().back()
  }
}
```

### Separate file data from scalar payload data

```ts title="app/validators/task.ts"
import vine from '@vinejs/vine'

export const createTaskValidator = vine.create({
  title: vine.string(),
  description: vine.string().optional(),
  attachment: vine.file({
    size: '5mb',
    extnames: ['pdf', 'jpg', 'jpeg', 'png'],
  }).optional(),
})
```

```ts title="app/controllers/tasks_controller.ts"
import string from '@adonisjs/core/helpers/string'
import type { HttpContext } from '@adonisjs/core/http'
import Task from '#models/task'
import { createTaskValidator } from '#validators/task'

export default class TasksController {
  async store({ request, response }: HttpContext) {
    const { attachment, ...data } = await request.validateUsing(createTaskValidator)

    const task = await Task.create(data)

    if (attachment) {
      const key = `tasks/${task.id}/${string.uuid()}.${attachment.extname}`
      await attachment.moveToDisk(key)

      task.attachmentKey = key
      await task.save()
    }

    return response.redirect().back()
  }
}
```

### Validate and store multiple uploaded files

Use this shape only when the route genuinely accepts several files in one request.

```ts title="app/validators/project.ts"
import vine from '@vinejs/vine'

export const uploadDocumentsValidator = vine.create({
  documents: vine.array(
    vine.file({
      size: '5mb',
      extnames: ['pdf', 'jpg', 'jpeg', 'png'],
    })
  ),
})
```

```ts title="app/controllers/project_documents_controller.ts"
import string from '@adonisjs/core/helpers/string'
import type { HttpContext } from '@adonisjs/core/http'
import ProjectDocument from '#models/project_document'
import { uploadDocumentsValidator } from '#validators/project'

export default class ProjectDocumentsController {
  async store({ request, params }: HttpContext) {
    const { documents } = await request.validateUsing(uploadDocumentsValidator)

    for (const document of documents) {
      const key = `projects/${params.id}/documents/${string.uuid()}.${document.extname}`
      await document.moveToDisk(key)

      await ProjectDocument.create({
        projectId: params.id,
        fileKey: key,
      })
    }
  }
}
```

### Generate a public file URL from a stored key

```ts title="app/transformers/user_transformer.ts"
import drive from '@adonisjs/drive/services/main'
import type User from '#models/user'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class UserTransformer extends BaseTransformer<User> {
  async toObject() {
    const { avatarKey } = this.resource

    return {
      ...this.pick(this.resource, ['id', 'name']),
      avatarUrl: avatarKey ? await drive.use().getUrl(avatarKey) : null,
    }
  }
}
```

### Generate a private signed URL from a stored key

```ts title="app/controllers/invoices_controller.ts"
import drive from '@adonisjs/drive/services/main'
import type { HttpContext } from '@adonisjs/core/http'
import Invoice from '#models/invoice'

export default class InvoicesController {
  async show({ params, auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const invoice = await Invoice.query()
      .where('id', params.id)
      .where('userId', user.id)
      .firstOrFail()

    const downloadUrl = await drive.use().getSignedUrl(invoice.fileKey, {
      expiresIn: '30 mins',
    })

    return response.redirect(downloadUrl)
  }
}
```

### Serve a private file URL inside an Edge template

```edge title="resources/views/pages/invoices/show.edge"
<a href="{{ await driveSignedUrl(invoice.fileKey, { expiresIn: '30 mins' }) }}">
  Download invoice
</a>
```
