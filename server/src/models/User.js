import { DataTypes } from 'sequelize'
import { sequelize, GOVERNORATES, ROLES, LANGUAGES, PLANS } from '../config/db.js'

const User = sequelize.define(
  'User',
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
    fullName: { type: DataTypes.STRING(120), allowNull: false },
    email: { type: DataTypes.STRING(190), allowNull: false, unique: true, validate: { isEmail: true } },
    passwordHash: { type: DataTypes.STRING(100), allowNull: false },
    role: { type: DataTypes.ENUM(...ROLES), allowNull: false },
    phone: { type: DataTypes.STRING(30) },
    governorate: { type: DataTypes.ENUM(...GOVERNORATES) },
    preferredLanguage: { type: DataTypes.ENUM(...LANGUAGES), allowNull: false, defaultValue: 'fr' },
    isVerified: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }, // true only when verificationStatus = verified (set by the admin)
    verificationStatus: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'unverified' }, // unverified | pending | changes_requested | verified | rejected
    // Only meaningful for owners; investors and admins keep the default.
    subscriptionPlan: { type: DataTypes.ENUM(...PLANS), allowNull: false, defaultValue: 'basic' },
    avatarUrl: { type: DataTypes.STRING(500) },
    acceptedRulesAt: { type: DataTypes.DATE },
    planExpiresAt: { type: DataTypes.DATE }, // paid plans: 30 days per verified payment
    heardFrom: { type: DataTypes.STRING(20) }, // optional sign-up question (insights)
    deletedAt: { type: DataTypes.DATE }, // soft delete: login refused from then on
    anonymizeAfter: { type: DataTypes.DATE }, // personal data replaced by the daily job after this date
    passwordChangedAt: { type: DataTypes.DATE }, // a password reset closes the sessions opened before this date
    adminRole: { type: DataTypes.STRING(12) }, // admins only: principal | verifier (Phase 3)
  },
  { tableName: 'users' },
)

User.prototype.toJSON = function toJSON() {
  const { passwordHash, ...safe } = this.get()
  return safe
}

export default User
