import { Info } from "lucide-react";

interface DemoNoticeBannerProps {
  title?: string;
  description: string;
}

export function DemoNoticeBanner({
  title = "Demonstration Preview",
  description,
}: DemoNoticeBannerProps) {
  return (
    <div
      role="note"
      className="flex items-start gap-3 rounded-2xl border border-[#eee0ad] bg-[#fff7df] px-4 py-3 text-xs text-[#6e5300]"
    >
      <Info size={16} className="mt-0.5 shrink-0 text-[#8b6500]" aria-hidden="true" />
      <p className="leading-relaxed">
        <strong className="font-bold text-[#30291b]">{title}:</strong>{" "}
        {description}
      </p>
    </div>
  );
}
