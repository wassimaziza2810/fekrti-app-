// Monthly revenue declarations: each one carries a supporting document (private) and can be flagged for the admin
// when the declared revenue jumps or drops sharply, or when the admin marks it by hand.
module.exports = {
  async up(qi, S) {
    await qi.createTable('revenue_declarations', {
      id: { type: S.INTEGER.UNSIGNED, allowNull: false, autoIncrement: true, primaryKey: true },
      projectId: { type: S.STRING(24), allowNull: false },
      month: { type: S.STRING(7), allowNull: false }, // YYYY-MM
      revenue: { type: S.INTEGER.UNSIGNED, allowNull: false }, // TND
      docKey: { type: S.STRING(48), allowNull: false }, // private storage key
      docName: { type: S.STRING(160), allowNull: false },
      status: { type: S.STRING(12), allowNull: false, defaultValue: 'normal' }, // normal | flagged | cleared
      flagReason: { type: S.STRING(30), allowNull: true }, // large_change | manual
      flagNote: { type: S.TEXT, allowNull: true },
      flaggedBy: { type: S.INTEGER.UNSIGNED, allowNull: true },
      flaggedAt: { type: S.DATE, allowNull: true },
      declaredBy: { type: S.INTEGER.UNSIGNED, allowNull: true },
      createdAt: { type: S.DATE, allowNull: false },
      updatedAt: { type: S.DATE, allowNull: false },
    })
    await qi.addIndex('revenue_declarations', ['projectId', 'month'], { unique: true, name: 'revenue_declarations_project_month' })
  },

  async down(qi) {
    await qi.dropTable('revenue_declarations')
  },
}
