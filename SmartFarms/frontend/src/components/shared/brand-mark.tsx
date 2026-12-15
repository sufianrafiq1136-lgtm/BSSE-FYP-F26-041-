import { Sprout } from "lucide-react";

interface BrandMarkProps {
  compact?: boolean;
  darkSurface?: boolean;
}

export function BrandMark({
  compact = false,
  darkSurface = false,
}: BrandMarkProps) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={`grid place-items-center rounded-2xl bg-[#fff1bd] text-[#8b6500] shrink-0 ${
          compact ? "h-9 w-9" : "h-11 w-11"
        }`}
      >
        <Sprout size={compact ? 20 : 24} strokeWidth={2.2} aria-hidden="true" />
      </div>
      <div className="min-w-0 leading-tight">
        <div
          className={`font-bold tracking-tight ${
            compact ? "text-base" : "text-lg"
          } ${darkSurface ? "text-white" : "text-[#30291b]"}`}
        >
          Smart
          <span className={darkSurface ? "text-[#ffe17a]" : "text-[#8b6500]"}>
            Farms
          </span>
        </div>
        {!compact && (
          <div
            className={`mt-0.5 text-[10px] font-bold uppercase tracking-[0.18em] ${
              darkSurface ? "text-[#d8cb9b]" : "text-[#70695d]"
            }`}
          >
            Poultry Platform
          </div>
        )}
      </div>
    </div>
  );
}
