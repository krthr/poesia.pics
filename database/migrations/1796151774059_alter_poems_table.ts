import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'poems'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.index(['expired_at', 'expires_at'], 'poems_expired_at_expires_at_index')
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropIndex(['expired_at', 'expires_at'], 'poems_expired_at_expires_at_index')
    })
  }
}
