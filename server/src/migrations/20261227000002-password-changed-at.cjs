// Password reset also closes the sessions that were open: tokens issued before passwordChangedAt are refused.
module.exports = {
  async up(qi, S) {
    await qi.addColumn('users', 'passwordChangedAt', { type: S.DATE, allowNull: true })
  },
  async down(qi) {
    await qi.removeColumn('users', 'passwordChangedAt')
  },
}
