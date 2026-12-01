import { resolve, sep } from 'node:path'
import app from '@adonisjs/core/services/app'
import { defineConfig } from '@adonisjs/static'

/**
 * Configuration options to tweak the static files middleware.
 * The complete set of options are documented on the
 * official documentation website.
 *
 * https://docs.adonisjs.com/guides/basics/static-file-server
 */
const staticServerConfig = defineConfig({
  /**
   * Enable or disable static file serving middleware.
   */
  enabled: true,

  /**
   * URL paths to look up in the "public" directory. Any other request
   * skips the filesystem and goes to your routes. Add the path of each
   * file or folder that you put in the "public" directory.
   */
  prefixes: ['/assets', '/favicon.ico', '/robots.txt', '/sitemap.xml', '/og-es.png', '/og-en.png'],

  /**
   * Generate ETag headers for client/proxy caching.
   */
  etag: true,

  /**
   * Include Last-Modified headers for conditional requests.
   */
  lastModified: true,

  /**
   * Policy for files starting with a dot.
   */
  dotFiles: 'ignore',

  /**
   * Enable Cache-Control headers with a short default lifetime for
   * non-fingerprinted static files such as /favicon.ico and /robots.txt.
   */
  cacheControl: true,
  maxAge: '1h',

  /**
   * Serve fingerprinted Vite bundles under /assets/* with long-lived
   * immutable caching.
   */
  headers: (filePath) => {
    const assetsDir = `${resolve(app.publicPath('assets'))}${sep}`
    if (filePath.startsWith(assetsDir)) {
      return {
        'Cache-Control': 'public, max-age=31536000, immutable',
      }
    }

    return {}
  },
})

export default staticServerConfig
