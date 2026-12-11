import { Schema } from "mongoose"
import { connectTenantDB, getTenantConnection } from "../config/tenantDb.js"
import { getTenantUserModel } from "../models/tenant/TenantUser.js"
import { hashPassword } from "../utils/password.js"
import { uid } from "../utils/ids.js"

const OWNER_PERMISSIONS = [
  "leads.view",
  "leads.create",
  "leads.update",
  "leads.delete",
  "students.view",
  "students.create",
  "students.update",
  "students.delete",
  "groups.view",
  "groups.create",
  "groups.update",
  "groups.delete",
  "attendance.view",
  "attendance.create",
  "attendance.update",
  "attendance.delete",
  "homework.view",
  "homework.create",
  "homework.update",
  "homework.delete",
  "payments.view",
  "payments.create",
  "payments.update",
  "payments.delete",
  "expenses.view",
  "expenses.create",
  "expenses.update",
  "expenses.delete",
  "payroll.view",
  "payroll.create",
  "payroll.update",
  "payroll.delete",
  "staff.view",
  "staff.create",
  "staff.update",
  "staff.delete",
  "settings.view",
  "settings.create",
  "settings.update",
  "settings.delete",
]

const tenantRoleSchema = new Schema(
  {
    _id: { type: String, required: true },
    orgId: { type: String, required: true, index: true },
    key: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    isPreset: { type: Boolean, default: false },
    teachesDefault: { type: Boolean, default: false },
    permissions: { type: [String], default: [] },
  },
  { timestamps: true, _id: false },
)

tenantRoleSchema.index({ orgId: 1, key: 1 }, { unique: true })

function getTenantRoleModel() {
  const conn = getTenantConnection()
  return conn.models.TenantRole ?? conn.model("TenantRole", tenantRoleSchema, "roles")
}

async function ensureOwnerRole(orgId) {
  const Role = getTenantRoleModel()
  let role = await Role.findOne({ orgId, key: "owner" })
  if (role) {
    role.permissions = [...OWNER_PERMISSIONS]
    role.name = "Владелец"
    role.teachesDefault = false
    role.isPreset = true
    await role.save()
    return role
  }
  return Role.create({
    _id: uid("role"),
    orgId,
    key: "owner",
    name: "Владелец",
    isPreset: true,
    teachesDefault: false,
    permissions: [...OWNER_PERMISSIONS],
  })
}

/**
 * Ensure the org owner can sign in to learnix-front (learnix-backend auth).
 * Platform owners live in learnix_platform; tenant admins live in the ielts DB.
 * Always binds orgId and Owner roleId (LX-207 / LX-254).
 */
export async function provisionTenantAdmin({ orgId, login, email, name, plainPassword }) {
  await connectTenantDB()
  const TenantUser = getTenantUserModel()
  const normalizedLogin = login.trim().toLowerCase()
  const normalizedEmail = email.trim().toLowerCase()
  const passwordHash = await hashPassword(plainPassword)
  const ownerRole = await ensureOwnerRole(orgId)

  const existing = await TenantUser.findOne({
    orgId,
    $or: [{ login: normalizedLogin }, { email: normalizedEmail }],
  })

  if (existing) {
    existing.orgId = orgId
    existing.name = name.trim()
    existing.login = normalizedLogin
    existing.email = normalizedEmail
    existing.type = "admin"
    existing.passwordHash = passwordHash
    existing.roleId = ownerRole._id
    existing.teaches = false
    await existing.save()
    return { userId: existing._id, created: false }
  }

  const user = await TenantUser.create({
    _id: uid("user"),
    orgId,
    login: normalizedLogin,
    email: normalizedEmail,
    name: name.trim(),
    type: "admin",
    passwordHash,
    isPremium: true,
    roleId: ownerRole._id,
    teaches: false,
  })

  return { userId: user._id, created: true }
}
