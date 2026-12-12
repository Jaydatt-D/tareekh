"use client"

// Toasts for short, passing news (saved, copied, offline), on the popover
// surface, in the page's theme, positioned where a thumb won't cover them.

import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from "lucide-react"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { useTheme } from "@/components/theme"

const Toaster = ({ ...props }: ToasterProps) => {
  const { resolved } = useTheme()
  return (
  <Sonner
    theme={resolved}
    className="toaster group"
    duration={4000}
    icons={{
      success: <CircleCheckIcon className="size-4 text-seal" />,
      info: <InfoIcon className="size-4 text-stamp" />,
      warning: <TriangleAlertIcon className="size-4 text-amber" />,
      error: <OctagonXIcon className="size-4 text-tareekh" />,
      loading: <Loader2Icon className="size-4 animate-spin" />,
    }}
    style={
      {
        "--normal-bg": "var(--popover)",
        "--normal-text": "var(--popover-foreground)",
        "--normal-border": "var(--border)",
        "--border-radius": "calc(var(--radius) * 1.25)",
      } as React.CSSProperties
    }
    {...props}
  />
  )
}

export { Toaster }
