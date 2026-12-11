import mongoose from "mongoose"
import { uid } from "../utils/ids.js"

const securityEventSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid("sec") },
    type: { type: String, enum: ["rate_limit"], default: "rate_limit", index: true },
    limiter: {
      type: String,
      enum: ["api", "auth", "entry_test"],
      required: true,
      index: true,
    },
    method: { type: String, required: true },
    path: { type: String, required: true, index: true },
    statusCode: { type: Number, default: 429 },
    ip: { type: String, index: true },
    userAgent: { type: String },
    orgId: { type: String, index: true, default: null },
    orgName: { type: String, default: null },
    userId: { type: String, index: true, default: null },
    userName: { type: String, default: null },
    userType: { type: String, default: null },
    limit: { type: Number },
    windowMs: { type: Number },
    hitCount: { type: Number, default: 1 },
  },
  { timestamps: { createdAt: true, updatedAt: true }, _id: false },
)

securityEventSchema.index({ createdAt: -1 })

securityEventSchema.methods.toJSON = function toJSON() {
  const o = this.toObject()
  return {
    id: o._id,
    type: o.type,
    limiter: o.limiter,
    method: o.method,
    path: o.path,
    statusCode: o.statusCode,
    ip: o.ip ?? null,
    userAgent: o.userAgent ?? null,
    orgId: o.orgId ?? null,
    orgName: o.orgName ?? null,
    userId: o.userId ?? null,
    userName: o.userName ?? null,
    userType: o.userType ?? null,
    limit: o.limit ?? null,
    windowMs: o.windowMs ?? null,
    hitCount: o.hitCount ?? 1,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  }
}

export const SecurityEvent = mongoose.model("SecurityEvent", securityEventSchema)
