import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'

test.group('SQLite connection', () => {
  test('enables WAL journal mode on a fresh file-backed database', async ({ assert, cleanup }) => {
    const tempDir = await mkdtemp(join(tmpdir(), 'poesiapics-wal-'))
    const connectionName = 'sqlite_wal_test'

    cleanup(async () => {
      await db.manager.close(connectionName, true)
      await rm(tempDir, { recursive: true, force: true })
    })

    const baseConfig = db.manager.get('sqlite')?.config
    assert.equal(baseConfig?.client, 'better-sqlite3')
    if (!baseConfig || baseConfig.client !== 'better-sqlite3') {
      return
    }

    db.manager.add(connectionName, {
      ...baseConfig,
      connection: {
        ...baseConfig.connection,
        filename: join(tempDir, 'fresh.sqlite3'),
      },
    })

    const [{ journal_mode: journalMode }] = await db
      .connection(connectionName)
      .rawQuery<Array<{ journal_mode: string }>>('PRAGMA journal_mode')

    assert.equal(journalMode.toLowerCase(), 'wal')
  })

  test('sets synchronous mode to NORMAL on the connection', async ({ assert }) => {
    const [{ synchronous }] =
      await db.rawQuery<Array<{ synchronous: number }>>('PRAGMA synchronous')

    assert.equal(synchronous, 1)
  })

  test('sets busy_timeout to 5000ms on the connection', async ({ assert }) => {
    const [{ timeout }] = await db.rawQuery<Array<{ timeout: number }>>('PRAGMA busy_timeout')

    assert.equal(timeout, 5000)
  })
})
