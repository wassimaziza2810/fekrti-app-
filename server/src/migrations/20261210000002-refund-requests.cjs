// Refund demands (owner and investor): the user writes why, the server fixes the amount from the
// payments it recorded, and the admin approves or refuses. No money moves here.
module.exports = {
  async up(qi, S) {
    await qi.createTable('refund_requests', {
      id: { type: S.INTEGER.UNSIGNED, allowNull: false, autoIncrement: true, primaryKey: true },
      userId: { type: S.INTEGER.UNSIGNED, allowNull: false },
      role: { type: S.STRING(10), allowNull: false },
      amount: { type: S.INTEGER.UNSIGNED, allowNull: false },
      currency: { type: S.STRING(3), allowNull: false, defaultValue: 'TND' },
      reason: { type: S.TEXT, allowNull: false },
      status: { type: S.STRING(12), allowNull: false, defaultValue: 'pending' }, // pending | approved | rejected
      paymentIds: { type: S.JSON, allowNull: true },
      decidedBy: { type: S.INTEGER.UNSIGNED, allowNull: true },
      decidedAt: { type: S.DATE, allowNull: true },
      decisionNote: { type: S.TEXT, allowNull: true },
      createdAt: { type: S.DATE, allowNull: false },
      updatedAt: { type: S.DATE, allowNull: false },
    })
    await qi.addIndex('refund_requests', ['userId', 'status'])
  },

  async down(qi) {
    await qi.dropTable('refund_requests')
  },
}
