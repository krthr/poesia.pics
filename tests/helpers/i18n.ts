/** Names of the ICU placeholders a message uses, apart from the plural `count` */
export function extractPlaceholders(text: string): string[] {
  const placeholders = new Set<string>()
  for (const match of text.matchAll(/\{(\w+)(?:,|\})/g)) {
    const name = match[1]!
    if (name !== 'count') {
      placeholders.add(name)
    }
  }
  return Array.from(placeholders).sort()
}
