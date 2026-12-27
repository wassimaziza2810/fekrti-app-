// Payouts and refunds that move money: each settlement keeps the bank transfer reference, its date and
// an optional proof file (private bucket, admin only). The investor then gets a receipt it can print.
module.exports = {
  async up(qi, S) {
    await qi.addColumn('payments', 'settledAt', { type: S.DATE, allowNull: true })
    await qi.addColumn('payments', 'settlementRef', { type: S.STRING(60), allowNull: true })
    await qi.addColumn('payments', 'proofKey', { type: S.STRING(64), allowNull: true })
    await qi.addColumn('payouts', 'settlementRef', { type: S.STRING(60), allowNull: true })
    await qi.addColumn('payouts', 'proofKey', { type: S.STRING(64), allowNull: true })
    await qi.addColumn('payouts', 'settledBy', { type: S.INTEGER.UNSIGNED, allowNull: true })
  },

  async down(qi) {
    await qi.removeColumn('payouts', 'settledBy')
    await qi.removeColumn('payouts', 'proofKey')
    await qi.removeColumn('payouts', 'settlementRef')
    await qi.removeColumn('payments', 'proofKey')
    await qi.removeColumn('payments', 'settlementRef')
    await qi.removeColumn('payments', 'settledAt')
  },
}
