const { table } = require('../config/migrationHelpers.cjs')

// Identity checked for each project (§5) + the admin's project-file score that feeds the ranking (§6).
// Projects already online were vetted with their account identity: they keep their visibility.
module.exports = {
  async up(qi, S) {
    await qi.addColumn('projects', 'identityConfirmedAt', { type: S.DATE, allowNull: true })
    await qi.addColumn('projects', 'dossierScore', { type: S.TINYINT.UNSIGNED, allowNull: true })
    await qi.createTable('project_identities', {
      id: { type: S.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      projectId: { type: S.STRING(24), allowNull: false, unique: true },
      identityDocumentId: { type: S.INTEGER.UNSIGNED, allowNull: false },
      status: { type: S.STRING(20), allowNull: false, defaultValue: 'pending' },
      note: { type: S.TEXT, allowNull: true },
      reviewedBy: { type: S.INTEGER.UNSIGNED, allowNull: true },
      reviewedAt: { type: S.DATE, allowNull: true },
      createdAt: { type: S.DATE, allowNull: false },
      updatedAt: { type: S.DATE, allowNull: false },
    })
    await qi.sequelize.query("UPDATE projects SET identityConfirmedAt = COALESCE(publishedAt, createdAt) WHERE publishedAt IS NOT NULL")
  },

  async down(qi) {
    await qi.dropTable('project_identities')
    await qi.removeColumn('projects', 'dossierScore')
    await qi.removeColumn('projects', 'identityConfirmedAt')
  },
}

void table
