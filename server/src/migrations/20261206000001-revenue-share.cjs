const { id, ts, user, project } = require('../config/migrationHelpers.cjs')

// Revenue sharing (docs/fekrti-ameliorations2.md §11): the percentage is chosen by the owner at launch and frozen
// by the approval; each month the owner declares its revenue, the server splits a part of it across the tickets.
module.exports = {
  async up(qi, S) {
    await qi.addColumn('projects', 'revenueSharePct', { type: S.TINYINT.UNSIGNED, allowNull: true })
    await qi.addColumn('projects', 'shareCompletedAt', { type: S.DATE, allowNull: true })
    await qi.addColumn('investments', 'totalReturned', { type: S.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 }) // TND received so far
    await qi.addColumn('investments', 'lastPayoutAt', { type: S.DATE, allowNull: true })
    await qi.createTable('payouts', {
      id: id(S),
      projectId: project(S),
      investmentId: { type: S.INTEGER.UNSIGNED, allowNull: false, references: { model: 'investments', key: 'id' }, onUpdate: 'CASCADE', onDelete: 'CASCADE' },
      investorId: user(S),
      month: { type: S.STRING(7), allowNull: false }, // YYYY-MM
      revenue: { type: S.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 }, // declared project revenue, TND
      amount: { type: S.INTEGER.UNSIGNED, allowNull: false }, // this ticket's share, TND
      status: { type: S.STRING(12), allowNull: false, defaultValue: 'due' }, // due | paid | missed
      paidAt: S.DATE,
      ...ts(S),
    })
    await qi.addIndex('payouts', ['projectId', 'month'])
    await qi.addIndex('payouts', ['investmentId', 'month'], { unique: true }) // one payout per ticket per month
    await qi.addIndex('payouts', ['investorId'])
  },

  async down(qi) {
    await qi.dropTable('payouts')
    await qi.removeColumn('investments', 'lastPayoutAt')
    await qi.removeColumn('investments', 'totalReturned')
    await qi.removeColumn('projects', 'shareCompletedAt')
    await qi.removeColumn('projects', 'revenueSharePct')
  },
}
