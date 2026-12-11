import { SecurityEvent } from "../models/SecurityEvent.js"
import { asyncHandler } from "../utils/asyncHandler.js"

function buildFilter(query) {
  const filter = { type: "rate_limit" }
  if (query.orgId) filter.orgId = query.orgId
  if (query.limiter) filter.limiter = query.limiter
  if (query.ip) filter.ip = query.ip

  const search = typeof query.search === "string" ? query.search.trim() : ""
  if (search) {
    const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")
    filter.$or = [
      { path: re },
      { ip: re },
      { orgName: re },
      { userName: re },
      { userId: re },
    ]
  }
  return filter
}

export const listSecurityEvents = asyncHandler(async (req, res) => {
  const page = Number(req.query.page ?? 1)
  const limit = Number(req.query.limit ?? 50)
  const filter = buildFilter(req.query)

  const [items, total] = await Promise.all([
    SecurityEvent.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    SecurityEvent.countDocuments(filter),
  ])

  res.json({
    items: items.map((e) => e.toJSON()),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  })
})

export const securityStats = asyncHandler(async (_req, res) => {
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000)

  const [events24hAgg, uniqueIps, uniqueOrgs, topOrgs] = await Promise.all([
    SecurityEvent.aggregate([
      { $match: { type: "rate_limit", createdAt: { $gte: since24h } } },
      {
        $group: {
          _id: null,
          events: { $sum: 1 },
          hits: { $sum: { $ifNull: ["$hitCount", 1] } },
        },
      },
    ]),
    SecurityEvent.distinct("ip", {
      type: "rate_limit",
      createdAt: { $gte: since24h },
      ip: { $ne: null },
    }),
    SecurityEvent.distinct("orgId", {
      type: "rate_limit",
      createdAt: { $gte: since24h },
      orgId: { $ne: null },
    }),
    SecurityEvent.aggregate([
      { $match: { type: "rate_limit", createdAt: { $gte: since24h }, orgId: { $ne: null } } },
      {
        $group: {
          _id: "$orgId",
          orgName: { $first: "$orgName" },
          events: { $sum: 1 },
          hits: { $sum: { $ifNull: ["$hitCount", 1] } },
        },
      },
      { $sort: { hits: -1 } },
      { $limit: 1 },
    ]),
  ])

  const agg = events24hAgg[0] ?? { events: 0, hits: 0 }
  const top = topOrgs[0] ?? null

  res.json({
    events24h: agg.events,
    hits24h: agg.hits,
    uniqueIps24h: uniqueIps.filter(Boolean).length,
    uniqueOrgs24h: uniqueOrgs.filter(Boolean).length,
    topOrg: top
      ? {
          orgId: top._id,
          orgName: top.orgName ?? top._id,
          events: top.events,
          hits: top.hits,
        }
      : null,
  })
})
