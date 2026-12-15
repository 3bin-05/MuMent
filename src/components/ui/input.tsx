import * as React from "react";
import { cn } from "@/lib/cn";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-10 w-full rounded-lg border border-[#E7E0F0] bg-white px-3 py-2 text-sm text-[#181322] placeholder:text-[#898394] focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#DDD6FE] disabled:cursor-not-allowed disabled:bg-[#F9F7FD] disabled:opacity-60",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";
