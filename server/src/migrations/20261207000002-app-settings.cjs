const { table } = require('../config/migrationHelpers.cjs')

// §9 Réglages: every admin change is one append-only row (key + value + effective date), so the history is
// complete and a future-dated change waits for its date instead of overwriting today's values.
module.exports = {
  async up(qi, S) {
    await qi.createTable('app_settings', {
      id: { type: S.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      key: { type: S.STRING(30), allowNull: false },
      value: { type: S.JSON, allowNull: false },
      effectiveAt: { type: S.DATE, allowNull: false },
      createdBy: { type: S.INTEGER.UNSIGNED, allowNull: true },
      note: { type: S.TEXT, allowNull: true },
      createdAt: { type: S.DATE, allowNull: false },
      updatedAt: { type: S.DATE, allowNull: false },
    })
    await qi.addIndex('app_settings', ['key', 'effectiveAt'])
  },

  async down(qi) {
    await qi.dropTable('app_settings')
  },
}

void table
