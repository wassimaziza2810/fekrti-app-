// Password reset (Phase 4): no mail service, so the admin generates a one-time link and gives it to the user.
// Only the SHA-256 hash of the token is stored: the raw token exists only in the link shown to the admin.
module.exports = {
  async up(qi, S) {
    await qi.createTable('password_reset_tokens', {
      id: { type: S.INTEGER.UNSIGNED, allowNull: false, autoIncrement: true, primaryKey: true },
      userId: { type: S.INTEGER.UNSIGNED, allowNull: false },
      tokenHash: { type: S.STRING(64), allowNull: false, unique: true },
      expiresAt: { type: S.DATE, allowNull: false },
      usedAt: { type: S.DATE, allowNull: true },
      createdBy: { type: S.INTEGER.UNSIGNED, allowNull: true },
      createdAt: { type: S.DATE, allowNull: false },
      updatedAt: { type: S.DATE, allowNull: false },
    })
    await qi.addIndex('password_reset_tokens', ['userId'])
  },

  async down(qi) {
    await qi.dropTable('password_reset_tokens')
  },
}
