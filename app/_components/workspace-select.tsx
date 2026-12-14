"use client";

import { useState, type ReactNode } from "react";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "./select";
import { cn } from "./ui";

type Option = string | { value: string; label: string };

export function WorkspaceSelect({ label, options, value, onValueChange, emptyLabel, disabled, className, onBlur, icon }: {
  label: string;
  options: readonly Option[];
  value: string;
  onValueChange: (value: string) => void;
  emptyLabel?: string;
  disabled?: boolean;
  className?: string;
  onBlur?: () => void;
  icon?: ReactNode;
}) {
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);

  return <Select value={`option:${value}`} onValueChange={(next) => onValueChange(next.slice("option:".length))} disabled={disabled}>
    <SelectTrigger aria-label={label} ref={setTrigger} onBlur={onBlur} className={cn("w-full", className)}>
      <SelectValue>{icon}</SelectValue>
    </SelectTrigger>
    {/* Keep portaled menus in the top layer when their trigger is in a native dialog. */}
    <SelectContent container={trigger?.closest("dialog")}>
      <SelectGroup>
        {emptyLabel && <SelectItem value="option:">{emptyLabel}</SelectItem>}
        {options.map((option) => {
          const choice = typeof option === "string" ? { value: option, label: option } : option;
          return <SelectItem key={choice.value} value={`option:${choice.value}`}>{choice.label}</SelectItem>;
        })}
      </SelectGroup>
    </SelectContent>
  </Select>;
}
