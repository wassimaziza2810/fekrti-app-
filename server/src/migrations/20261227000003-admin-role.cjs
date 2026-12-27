// Two admin roles (Phase 3): principal (runs the platform) and verifier (checks identities, projects, proofs, reports).
// Existing admins become principal so nothing they do today is lost.
module.exports = {
  async up(qi, S) {
    await qi.addColumn('users', 'adminRole', { type: S.STRING(12), allowNull: true }) // principal | verifier (admins only)
    await qi.sequelize.query("UPDATE users SET adminRole = 'principal' WHERE role = 'admin' AND adminRole IS NULL")
  },
  async down(qi) {
    await qi.removeColumn('users', 'adminRole')
  },
}
