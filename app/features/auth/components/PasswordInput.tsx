"use client";

import { useState, type ComponentProps } from "react";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useTranslations } from "#/i18n/client";
import { cn } from "#/lib/utils";

export function PasswordInput({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  const [visible, setVisible] = useState(false);
  const t = useTranslations();
  return (
    <div className="relative">
      <input {...props} type={visible ? "text" : "password"} className={cn("min-h-11 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 pr-12 text-base text-slate-950", className, "pr-12")} />
      <button type="button" disabled={props.disabled} aria-label={t(visible ? "auth.hidePassword" : "auth.showPassword")} aria-pressed={visible} onClick={() => setVisible((current) => !current)} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-slate-600 hover:bg-slate-100 disabled:opacity-50">
        {visible ? <EyeOffIcon aria-hidden="true" className="size-5" /> : <EyeIcon aria-hidden="true" className="size-5" />}
      </button>
    </div>
  );
}
