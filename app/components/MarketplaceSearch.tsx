import { SearchIcon } from "lucide-react";

export function MarketplaceSearch({ action, label, placeholder, defaultValue = "" }: {
  action: string;
  label: string;
  placeholder: string;
  defaultValue?: string;
}) {
  return (
    <form suppressHydrationWarning action={action} role="search" aria-label={label} className="order-last flex h-12 min-w-0 basis-full items-center gap-2 rounded-2xl border border-slate-300 bg-slate-50 p-1 pl-4 transition focus-within:border-orange-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-orange-100 md:order-none md:flex-1 md:basis-auto">
      <input suppressHydrationWarning type="search" name="q" aria-label={label} defaultValue={defaultValue} placeholder={placeholder} className="min-w-0 flex-1 border-0 bg-transparent text-base text-slate-950 outline-none placeholder:text-slate-500 md:text-sm" />
      <button type="submit" aria-label={label} className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-orange-700 text-white transition hover:bg-orange-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700">
        <SearchIcon aria-hidden="true" className="size-5" />
      </button>
    </form>
  );
}
