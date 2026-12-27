// Refund demands settled for real: the admin pays a request by bank transfer and keeps the reference
// and an optional proof. A refund payment row is created so the user's balance and history show it.
module.exports = {
  async up(qi, S) {
    await qi.addColumn('refund_requests', 'settledAt', { type: S.DATE, allowNull: true })
    await qi.addColumn('refund_requests', 'settlementRef', { type: S.STRING(60), allowNull: true })
    await qi.addColumn('refund_requests', 'proofKey', { type: S.STRING(64), allowNull: true })
    await qi.addColumn('refund_requests', 'settledBy', { type: S.INTEGER.UNSIGNED, allowNull: true })
    await qi.addColumn('refund_requests', 'paymentId', { type: S.INTEGER.UNSIGNED, allowNull: true })
  },

  async down(qi) {
    await qi.removeColumn('refund_requests', 'paymentId')
    await qi.removeColumn('refund_requests', 'settledBy')
    await qi.removeColumn('refund_requests', 'proofKey')
    await qi.removeColumn('refund_requests', 'settlementRef')
    await qi.removeColumn('refund_requests', 'settledAt')
  },
}
