import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ComponentProps } from "react";

export function cn(...values: ClassValue[]) {
  return twMerge(clsx(values));
}

export function Button({ className, variant = "outline", type = "button", ...props }: ComponentProps<"button"> & {
  variant?: "outline" | "primary" | "ghost" | "danger";
}) {
  return <button type={type} className={cn("button", variant, className)} {...props} />;
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn("input", className)} {...props} />;
}

export function Badge({ className, ...props }: ComponentProps<"span">) {
  return <span className={cn("badge", className)} {...props} />;
}
