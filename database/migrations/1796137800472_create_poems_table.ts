import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'poems'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.string('slug', 16).notNullable().unique()
      table.string('mood', 32).notNullable()
      table.string('locale', 8).notNullable()
      table.string('title', 255).nullable()
      table.text('body').nullable()
      table.string('photo_key', 255).nullable()
      table.integer('photo_width').unsigned().nullable()
      table.integer('photo_height').unsigned().nullable()
      table.string('palette_color_a', 7).nullable()
      table.string('palette_color_b', 7).nullable()
      table.string('palette_color_c', 7).nullable()
      table.float('palette_seed').nullable()
      table.string('model', 120).nullable()
      table.timestamp('expires_at').notNullable().index()
      table.timestamp('expired_at').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
