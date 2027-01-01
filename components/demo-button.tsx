import type { ComponentProps } from "react";
import { cn } from "cn";

export function DemoButton({
  primary = false,
  className,
  ...props
}: ComponentProps<"button"> & { primary?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "h-9 cursor-pointer rounded-md px-3 text-sm font-medium outline-offset-2 transition-colors focus-visible:outline-2 focus-visible:outline-ring",
        primary
          ? "bg-primary text-primary-foreground hover:bg-primary/85"
          : "bg-secondary text-secondary-foreground hover:bg-secondary/70",
        className,
      )}
      {...props}
    />
  );
}
