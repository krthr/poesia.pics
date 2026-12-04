import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'poems'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.index(['created_at', 'id'], 'poems_created_at_id_index')
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropIndex(['created_at', 'id'], 'poems_created_at_id_index')
    })
  }
}
