import { Warehouse } from "lucide-react";

interface BrandMarkProps {
  compact?: boolean;
}

export function BrandMark({ compact = false }: BrandMarkProps) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={`grid shrink-0 place-items-center rounded-[10px] bg-[#ddebdd] text-[#24684d] ${
          compact ? "h-9 w-9" : "h-10 w-10"
        }`}
      >
        <Warehouse
          size={compact ? 19 : 22}
          strokeWidth={1.9}
          aria-hidden="true"
        />
      </div>
      <span
        className={`font-bold tracking-tight text-[#173d30] ${
          compact ? "text-base" : "text-xl"
        }`}
      >
        Smart Farms
      </span>
    </div>
  );
}
