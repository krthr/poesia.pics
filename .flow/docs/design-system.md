## Contents

Read when planning a Vue page, component, layout, form, or any other UI surface.

- Make new UI feel native to the existing application
- Reuse the project's components, tokens, spacing, and interaction patterns
- Find the smallest set of existing screens and styles needed to guide a change
- Surface a genuine component gap before introducing a new visual convention

## Recommended Defaults

- This project has no written design-system guidelines. Discover the system by reading existing code before proposing UI.
- List directories first. Do not read every file. Use `ls` / `glob` over `inertia/pages/`, `inertia/components/`, `inertia/layouts/` (and any CSS / token files like `inertia/css/`, `tailwind.config.*`) to enumerate what exists.
- Then read selectively. Pick only files relevant to the current task — the pages being planned, the components those pages will compose, the layout they will sit in. Use the brief + earlier blueprint steps to scope the selection.
- Reuse existing components by file path. Mirror existing conventions for spacing, color tokens, form patterns, navigation. Do not install a component library such as `primevue` or `vuetify`, or add a new token file. Use the components and tokens found in the listing step.
- If a needed component does not exist, surface the gap to the user with the closest existing component and a proposal. Do not invent silently.

## Recipes

```vue title="inertia/pages/posts/create.vue"
<script setup lang="ts">
import DefaultLayout from '~/layouts/default.vue'
import Button from '~/components/button.vue'

defineOptions({ layout: DefaultLayout })
</script>

<template>
  <Button type="submit">Create post</Button>
</template>
```
