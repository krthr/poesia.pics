import type { HttpContext } from '@adonisjs/core/http'
import { DEFAULT_LOCALE, Locale, LOCALES } from '#shared/locale'

const INDEXABLE_PATHS = ['/'] as const

export default class ShowSitemapController {
  handle({ response }: HttpContext) {
    const urlEntries = INDEXABLE_PATHS.flatMap((path) => {
      const alternates = [
        ...LOCALES.map((locale) => ({
          hreflang: locale.language,
          href: new Locale(locale.code).canonicalUrl(path),
        })),
        {
          hreflang: 'x-default',
          href: new Locale(DEFAULT_LOCALE).canonicalUrl(path),
        },
      ]

      const alternateTags = alternates
        .map(
          ({ hreflang, href }) =>
            `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${href}" />`
        )
        .join('\n')

      return LOCALES.map((locale) => {
        const loc = new Locale(locale.code).canonicalUrl(path)
        return `  <url>\n    <loc>${loc}</loc>\n${alternateTags}\n  </url>`
      })
    }).join('\n')

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
      urlEntries,
      '</urlset>',
      '',
    ].join('\n')

    response.header('Content-Type', 'application/xml; charset=utf-8')
    return xml
  }
}
