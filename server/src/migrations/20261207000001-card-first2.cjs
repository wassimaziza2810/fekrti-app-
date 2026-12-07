const { table } = require('../config/migrationHelpers.cjs')

// §9: the admin sees the first two digits of a card and its status — never the full number (§8).
// Existing cards stay null and read as "••" until they are used again.
module.exports = {
  async up(qi, S) {
    await qi.addColumn('payment_cards', 'first2', { type: S.STRING(2), allowNull: true })
  },

  async down(qi) {
    await qi.removeColumn('payment_cards', 'first2')
  },
}

void table
