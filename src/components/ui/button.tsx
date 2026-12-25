import * as React from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-xl border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all duration-150 outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-xs hover:bg-navy-900",
        outline:
          "border-navy-950/12 bg-white text-navy-950 shadow-2xs hover:bg-surface hover:border-navy-950/20 aria-expanded:bg-surface aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-tint aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-tint/80 hover:text-navy-950 aria-expanded:bg-tint/80 aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-9 gap-1.5 px-3.5 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
        xs: "h-7 gap-1 rounded-lg px-2.5 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 rounded-lg px-3 text-[13px] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-10 gap-2 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        icon: "size-9",
        "icon-xs":
          "size-7 rounded-lg in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-8 rounded-lg in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

interface ButtonProps
  extends Omit<ButtonPrimitive.Props, "render">,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

type LinkLikeChildProps = {
  href?: string | Record<string, unknown>
  className?: string
  onClick?: React.MouseEventHandler<HTMLElement>
}

function isLinkLikeChild(
  child: React.ReactElement,
): child is React.ReactElement<LinkLikeChildProps> {
  const childProps = child.props as LinkLikeChildProps
  return (
    typeof childProps.href === "string" ||
    (typeof childProps.href === "object" && childProps.href !== null)
  )
}

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  children,
  ...props
}: ButtonProps) {
  const computedClassName = cn(buttonVariants({ variant, size, className }))

  if (asChild && React.isValidElement(children)) {
    // Base UI defaults `nativeButton` to true and merges `type="button"` onto the
    // render element. On Next.js <Link> (an <a>), that invalid attribute can
    // prevent navigation on mobile Safari — style links without button semantics.
    if (isLinkLikeChild(children)) {
      const {
        disabled,
        onClick,
        type: _buttonType,
        nativeButton: _nativeButton,
        focusableWhenDisabled: _focusableWhenDisabled,
        ...linkProps
      } = props
      void _buttonType
      void _nativeButton
      void _focusableWhenDisabled
      const childOnClick = children.props.onClick
      const needsClickHandler = Boolean(disabled || onClick || childOnClick)
      const mergedProps: Record<string, unknown> = {
        ...linkProps,
        "data-slot": "button",
        "aria-disabled": disabled || undefined,
        tabIndex: disabled ? -1 : linkProps.tabIndex,
        className: cn(
          computedClassName,
          disabled && "pointer-events-none opacity-50",
          children.props.className,
        ),
      }
      if (needsClickHandler) {
        const parentOnClick = onClick as
          | React.MouseEventHandler<HTMLElement>
          | undefined
        mergedProps.onClick = (event: React.MouseEvent<HTMLElement>) => {
          if (disabled) {
            event.preventDefault()
            return
          }
          childOnClick?.(event)
          if (!event.defaultPrevented) {
            parentOnClick?.(event)
          }
        }
      }
      return React.cloneElement(
        children,
        mergedProps as Partial<LinkLikeChildProps>,
      )
    }

    return (
      <ButtonPrimitive
        data-slot="button"
        className={computedClassName}
        nativeButton={false}
        render={children as React.ReactElement}
        {...props}
      />
    )
  }

  return (
    <ButtonPrimitive
      data-slot="button"
      className={computedClassName}
      {...props}
    >
      {children}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
