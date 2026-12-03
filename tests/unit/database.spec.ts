import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'

test.group('SQLite connection', () => {
  test('enables WAL journal mode on the file-backed database', async ({ assert }) => {
    const [{ journal_mode: journalMode }] =
      await db.rawQuery<Array<{ journal_mode: string }>>('PRAGMA journal_mode')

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
