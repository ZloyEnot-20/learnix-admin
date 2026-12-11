"use client"

import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ChevronLeft, ChevronRight, RefreshCw, Search, ShieldAlert } from "lucide-react"
import {
  orgsApi,
  securityApi,
  type Organization,
  type SecurityEventEntry,
  type SecurityLimiter,
  type SecurityStats,
} from "@/lib/api"
import { StatCardsSkeleton, TableSkeleton } from "@/components/skeletons"
import { cn } from "@/lib/utils"

const LIMITER_LABELS: Record<SecurityLimiter, string> = {
  api: "API",
  auth: "Auth",
  entry_test: "Entry test",
}

const METHOD_CLS: Record<string, string> = {
  GET: "border-sky-200 bg-sky-50 text-sky-700",
  POST: "border-emerald-200 bg-emerald-50 text-emerald-700",
  PUT: "border-amber-200 bg-amber-50 text-amber-800",
  PATCH: "border-orange-200 bg-orange-50 text-orange-700",
  DELETE: "border-rose-200 bg-rose-50 text-rose-700",
}

function formatTimestamp(value: string): string {
  const d = new Date(value)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function methodClass(method: string) {
  return METHOD_CLS[method.toUpperCase()] ?? "border-slate-200 bg-slate-50 text-slate-700"
}

export default function SecuritySection() {
  const [items, setItems] = useState<SecurityEventEntry[]>([])
  const [stats, setStats] = useState<SecurityStats | null>(null)
  const [orgs, setOrgs] = useState<Organization[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [search, setSearch] = useState("")
  const [searchInput, setSearchInput] = useState("")
  const [limiter, setLimiter] = useState<SecurityLimiter | "all">("all")
  const [orgId, setOrgId] = useState("all")
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    orgsApi.list().then(setOrgs).catch(() => {})
  }, [])

  const load = useCallback(
    async (opts?: { pageOverride?: number }) => {
      const currentPage = opts?.pageOverride ?? page
      setError(null)
      try {
        const [listRes, statsRes] = await Promise.all([
          securityApi.list({
            page: currentPage,
            limit: 50,
            limiter,
            orgId: orgId !== "all" ? orgId : undefined,
            search: search || undefined,
          }),
          securityApi.stats(),
        ])
        setItems(listRes.items)
        setTotal(listRes.total)
        setPages(listRes.pages)
        setPage(listRes.page)
        setStats(statsRes)
      } catch {
        setError("Failed to load security events. Check your connection and try again.")
      }
    },
    [page, limiter, orgId, search],
  )

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    load().finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [load])

  const onRefresh = async () => {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }

  const applySearch = () => {
    setPage(1)
    setSearch(searchInput.trim())
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <StatCardsSkeleton count={3} className="lg:grid-cols-3" />
        <Card>
          <CardContent className="pt-5">
            <TableSkeleton rows={8} columns={7} />
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs font-medium text-slate-500">Blocked (24h)</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {stats?.hits24h ?? 0}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              {stats?.events24h ?? 0} log {stats?.events24h === 1 ? "entry" : "entries"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs font-medium text-slate-500">Unique IPs (24h)</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {stats?.uniqueIps24h ?? 0}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              {stats?.uniqueOrgs24h ?? 0} org{(stats?.uniqueOrgs24h ?? 0) === 1 ? "" : "s"} involved
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs font-medium text-slate-500">Top org (24h)</p>
            <p className="mt-1 truncate text-2xl font-semibold tracking-tight text-slate-900">
              {stats?.topOrg?.orgName ?? "—"}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              {stats?.topOrg ? `${stats.topOrg.hits} hits` : "No org attributed yet"}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                className="pl-9"
                placeholder="Search path, IP, organization, or user…"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") applySearch()
                }}
              />
            </div>
            <Select
              value={limiter}
              onValueChange={(v) => {
                setPage(1)
                setLimiter(v as SecurityLimiter | "all")
              }}
            >
              <SelectTrigger className="w-full sm:w-[140px]">
                <SelectValue placeholder="Limiter" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="api">API</SelectItem>
                <SelectItem value="auth">Auth</SelectItem>
                <SelectItem value="entry_test">Entry test</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={orgId}
              onValueChange={(v) => {
                setPage(1)
                setOrgId(v)
              }}
            >
              <SelectTrigger className="w-full sm:w-[200px]">
                <SelectValue placeholder="Organization" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All organizations</SelectItem>
                {orgs.map((org) => (
                  <SelectItem key={org.id} value={org.id}>
                    {org.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={onRefresh}
              disabled={refreshing}
            >
              <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", refreshing && "animate-spin")} />
              Refresh
            </Button>
          </div>

          {error ? <p className="text-sm text-rose-600">{error}</p> : null}

          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
              <ShieldAlert className="h-8 w-8 text-slate-300" />
              <p className="text-sm font-medium text-slate-700">No rate-limit events yet</p>
              <p className="max-w-sm text-xs text-slate-500">
                When clients exceed API limits (1200 req / 15 min), blocked attempts appear here with
                IP, organization, and request details.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                    <th className="pb-2 pr-4 font-medium">Time</th>
                    <th className="pb-2 pr-4 font-medium">Method</th>
                    <th className="pb-2 pr-4 font-medium">Path</th>
                    <th className="pb-2 pr-4 font-medium">Status</th>
                    <th className="pb-2 pr-4 font-medium">IP</th>
                    <th className="pb-2 pr-4 font-medium">Organization</th>
                    <th className="pb-2 font-medium">Hits</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => (
                    <tr key={row.id} className="border-b border-slate-100 last:border-0">
                      <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-xs text-slate-600 tabular-nums">
                        {formatTimestamp(row.createdAt)}
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge className={cn("rounded-md font-mono text-[11px]", methodClass(row.method))}>
                          {row.method}
                        </Badge>
                      </td>
                      <td className="max-w-[280px] truncate py-2.5 pr-4 font-mono text-xs text-slate-800" title={row.path}>
                        {row.path}
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge className="rounded-md border-rose-200 bg-rose-50 font-mono text-[11px] text-rose-700">
                          {row.statusCode}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-xs text-slate-700">
                        {row.ip ?? "—"}
                      </td>
                      <td className="max-w-[180px] truncate py-2.5 pr-4 text-slate-700" title={row.orgName ?? undefined}>
                        <div className="truncate">{row.orgName ?? "—"}</div>
                        {row.userName ? (
                          <div className="truncate text-[11px] text-slate-400">
                            {row.userName}
                            {row.userType ? ` · ${row.userType}` : ""}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2.5">
                        <div className="flex flex-col">
                          <span className="tabular-nums text-slate-800">{row.hitCount}</span>
                          <span className="text-[11px] text-slate-400">
                            {LIMITER_LABELS[row.limiter] ?? row.limiter}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {total > 0 ? (
            <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <p className="text-xs text-slate-500">
                {total} event{total === 1 ? "" : "s"}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-xs tabular-nums text-slate-500">
                  {page} / {pages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}
