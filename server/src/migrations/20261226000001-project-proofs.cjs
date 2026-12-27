// Proof that the project exists: photos, a quote or an invoice. Private files (admin eyes only), one row per file.
module.exports = {
  async up(qi, S) {
    await qi.createTable('project_proofs', {
      id: { type: S.INTEGER.UNSIGNED, allowNull: false, autoIncrement: true, primaryKey: true },
      projectId: { type: S.STRING(24), allowNull: false },
      kind: { type: S.STRING(10), allowNull: false }, // photo | quote | invoice
      name: { type: S.STRING(160), allowNull: false },
      key: { type: S.STRING(48), allowNull: false }, // private storage key, never sent to the client
      uploadedBy: { type: S.INTEGER.UNSIGNED, allowNull: false },
      createdAt: { type: S.DATE, allowNull: false },
      updatedAt: { type: S.DATE, allowNull: false },
    })
    await qi.addIndex('project_proofs', ['projectId'], { name: 'project_proofs_project' })
  },

  async down(qi) {
    await qi.dropTable('project_proofs')
  },
}
