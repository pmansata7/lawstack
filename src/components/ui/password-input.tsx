"use client"

import * as React from "react"
import { Eye, EyeOff } from "lucide-react"
import { cn } from "cn"
import { Input } from "@/components/ui/input"

export interface PasswordInputProps
  extends Omit<React.ComponentProps<typeof Input>, "type"> {
  showLabel?: string
  hideLabel?: string
}

function PasswordInput({
  className,
  disabled,
  showLabel = "Show password",
  hideLabel = "Hide password",
  autoCapitalize = "none",
  spellCheck = false,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = React.useState(false)
  const label = visible ? hideLabel : showLabel

  return (
    <div className="relative">
      <Input
        type={visible ? "text" : "password"}
        disabled={disabled}
        autoCapitalize={autoCapitalize}
        spellCheck={spellCheck}
        className={cn("pr-11", className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        disabled={disabled}
        aria-label={label}
        aria-pressed={visible}
        title={label}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-ink-400 transition-colors hover:text-navy-950 focus-visible:text-navy-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-950/20 disabled:pointer-events-none disabled:opacity-50 dark:text-muted-foreground dark:hover:text-foreground"
      >
        {visible ? (
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Eye className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  )
}

export { PasswordInput }
