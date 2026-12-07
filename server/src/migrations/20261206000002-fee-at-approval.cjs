const { table } = require('../config/migrationHelpers.cjs')

// Launch fee paid at approval and commission frozen at the same moment (docs/ameliorations.md §5, §6, §7).
// A project becomes public only once feePaidAt is set: the owner never pays for a project that was refused.
module.exports = {
  async up(qi, S) {
    await qi.addColumn('projects', 'feePaidAt', { type: S.DATE, allowNull: true })
    await qi.addColumn('projects', 'commissionPct', { type: S.TINYINT.UNSIGNED, allowNull: true })
    await qi.addColumn('projects', 'commissionChargedAt', { type: S.DATE, allowNull: true })
    await qi.addColumn('projects', 'commissionMillimes', { type: S.INTEGER.UNSIGNED, allowNull: true })
  },

  async down(qi) {
    await qi.removeColumn('projects', 'commissionMillimes')
    await qi.removeColumn('projects', 'commissionChargedAt')
    await qi.removeColumn('projects', 'commissionPct')
    await qi.removeColumn('projects', 'feePaidAt')
  },
}
