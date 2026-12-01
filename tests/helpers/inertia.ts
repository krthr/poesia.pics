import type { InertiaPagePayload } from '#tests/helpers/types'

/** Reads the Inertia page object a server-rendered HTML response carries */
export function extractInertiaPage(html: string): InertiaPagePayload {
  const scriptMatch = html.match(/<script[^>]+data-page="app"[^>]*>([\s\S]*?)<\/script>/)
  if (scriptMatch?.[1]) {
    return JSON.parse(scriptMatch[1]) as InertiaPagePayload
  }

  const attrMatch = html.match(/data-page="([^"]+)"/)
  if (!attrMatch?.[1]) {
    throw new Error('Could not find Inertia page payload in HTML response')
  }
  const decoded = attrMatch[1]
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
  return JSON.parse(decoded) as InertiaPagePayload
}
