import { Info } from "lucide-react";

interface DemoNoticeBannerProps {
  title?: string;
  description: string;
}

export function DemoNoticeBanner({
  title = "Demonstration data",
  description,
}: DemoNoticeBannerProps) {
  return (
    <div
      role="note"
      className="flex items-start gap-3 rounded-xl border border-[#cde0cf] bg-[#e5f2e8] px-4 py-3 text-xs text-[#26523e]"
    >
      <Info
        size={16}
        className="mt-0.5 shrink-0 text-[#24684d]"
        aria-hidden="true"
      />
      <p className="leading-relaxed">
        <strong className="font-semibold text-[#173d30]">{title}:</strong>{" "}
        {description}
      </p>
    </div>
  );
}
