import { cn } from "@/lib/utils"

const VARIANT_CLS = {
  default: "border-transparent bg-slate-900 text-white",
  secondary: "border-transparent bg-slate-100 text-slate-700",
  outline: "border-slate-200 bg-white text-slate-700",
} as const

export function Badge({
  className,
  children,
  variant = "default",
}: {
  className?: string
  children: React.ReactNode
  variant?: keyof typeof VARIANT_CLS
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
        VARIANT_CLS[variant],
        className,
      )}
    >
      {children}
    </span>
  )
}
