import React from "react";
import { Input } from "@/app/components/ui/input";

export function PublishTimeInput({
  id,
  value,
  timezone,
  onChange,
}: {
  id: string;
  value: string;
  timezone: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-slate-700">
        Published At *
      </label>
      <Input
        id={id}
        type="datetime-local"
        required
        max="9999-12-31T23:59"
        aria-describedby={`${id}-timezone`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <p id={`${id}-timezone`} className="mt-1 text-[11px] text-slate-500">
        Account time zone: {timezone}
      </p>
    </div>
  );
}
