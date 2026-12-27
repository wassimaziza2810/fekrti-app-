// The Circle (Phase 3): big investors ask to join, the principal admin approves (10 new members per quarter),
// then the member pays 650 TND per year to activate. One membership row per investor.
module.exports = {
  async up(qi, S) {
    await qi.createTable('cercle_memberships', {
      id: { type: S.INTEGER.UNSIGNED, allowNull: false, autoIncrement: true, primaryKey: true },
      userId: { type: S.INTEGER.UNSIGNED, allowNull: false, unique: true },
      status: { type: S.STRING(12), allowNull: false, defaultValue: 'pending' }, // pending | approved | active | rejected
      decisionNote: { type: S.TEXT, allowNull: true },
      decidedBy: { type: S.INTEGER.UNSIGNED, allowNull: true },
      decidedAt: { type: S.DATE, allowNull: true },
      startsAt: { type: S.DATE, allowNull: true },
      expiresAt: { type: S.DATE, allowNull: true },
      paymentId: { type: S.INTEGER.UNSIGNED, allowNull: true },
      createdAt: { type: S.DATE, allowNull: false },
      updatedAt: { type: S.DATE, allowNull: false },
    })
    await qi.addIndex('cercle_memberships', ['status', 'decidedAt'])
  },

  async down(qi) {
    await qi.dropTable('cercle_memberships')
  },
}
