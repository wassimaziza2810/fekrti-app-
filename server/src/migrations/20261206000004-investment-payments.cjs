// Phase 3 (ameliorations.md §8): an investment is paid by card, held as "reserved" and released in two steps.
// Only the card brand and last 4 digits are ever stored: never the full number, never the CVC.
module.exports = {
  async up(qi, S) {
    await qi.addColumn('payments', 'cardId', { type: S.INTEGER.UNSIGNED, allowNull: true })
    await qi.addColumn('payments', 'investmentId', { type: S.INTEGER.UNSIGNED, allowNull: true })
    await qi.addColumn('investments', 'status', { type: S.STRING(20), allowNull: false, defaultValue: 'reserved' })
    await qi.addColumn('investments', 'paymentId', { type: S.INTEGER.UNSIGNED, allowNull: true })
    await qi.addColumn('investments', 'retractedAt', { type: S.DATE, allowNull: true })
    await qi.addColumn('investments', 'refundedAt', { type: S.DATE, allowNull: true })
    await qi.addColumn('investments', 'disputeOpenedAt', { type: S.DATE, allowNull: true })
    await qi.addColumn('investments', 'disputeReason', { type: S.TEXT, allowNull: true })
    await qi.addColumn('investments', 'firstReleaseAt', { type: S.DATE, allowNull: true })
    await qi.addColumn('investments', 'secondReleaseAt', { type: S.DATE, allowNull: true })
    await qi.createTable('payment_cards', {
      id: { type: S.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
      userId: { type: S.INTEGER.UNSIGNED, allowNull: false },
      brand: { type: S.STRING(20), allowNull: false },
      last4: { type: S.STRING(4), allowNull: false },
      expiryMonth: { type: S.TINYINT.UNSIGNED, allowNull: true },
      expiryYear: { type: S.SMALLINT.UNSIGNED, allowNull: true },
      isDefault: { type: S.BOOLEAN, allowNull: false, defaultValue: false },
      createdAt: { type: S.DATE, allowNull: false },
      updatedAt: { type: S.DATE, allowNull: false },
    })
    // Tickets agreed before this phase were already released to their owner.
    await qi.sequelize.query("UPDATE investments SET status = 'released_2' WHERE confirmedByOwner = 1 AND confirmedByInvestor = 1")
  },

  async down(qi) {
    await qi.dropTable('payment_cards')
    for (const c of ['secondReleaseAt', 'firstReleaseAt', 'disputeReason', 'disputeOpenedAt', 'refundedAt', 'retractedAt', 'paymentId', 'status']) {
      await qi.removeColumn('investments', c)
    }
    await qi.removeColumn('payments', 'investmentId')
    await qi.removeColumn('payments', 'cardId')
  },
}
