import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D28D9]",
  {
    variants: {
      variant: {
        default: "bg-[#6D28D9] text-white hover:bg-[#5B21B6]",
        secondary:
          "bg-[#F3EEFC] text-[#181322] border border-[#DDD6FE] hover:bg-[#EDE5FB]",
        outline:
          "border border-[#E7E0F0] bg-white text-[#181322] hover:bg-[#F9F7FD] hover:border-[#D3C6E6]",
        ghost: "text-[#625B70] hover:bg-[#F9F7FD] hover:text-[#181322]",
        destructive: "bg-[#B91C1C] text-white hover:bg-[#991B1B]",
        link: "text-[#6D28D9] underline-offset-4 hover:underline p-0 h-auto",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-11 rounded-lg px-6 text-base",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  }
);
Button.displayName = "Button";
