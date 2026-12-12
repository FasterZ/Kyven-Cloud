import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
const variants = cva(
  "inline-flex items-center justify-center gap-2.5 rounded-xl transition disabled:opacity-60 disabled:pointer-events-none cursor-pointer font-bold text-sm h-12 px-6 hover:brightness-115",
  {
    variants: {
      variant: {
        primary: "primary",
        outline: "outline-btn",
        plain: "hover:bg-white/5",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);
export function Button({
  asChild,
  variant,
  className,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof variants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp className={twMerge(variants({ variant }), className)} {...props} />
  );
}
