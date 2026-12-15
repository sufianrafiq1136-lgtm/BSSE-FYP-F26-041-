import { ArrowLeft, Compass } from "lucide-react";
import Link from "next/link";
import { BrandMark } from "@/components/shared/brand-mark";

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#fffdf7] px-4 py-12">
      <div className="w-full max-w-md text-center">
        <div className="mb-8 flex justify-center">
          <BrandMark compact />
        </div>
        <section className="sf-card p-8">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-[#fff3c8] text-[#8b6500]">
            <Compass size={28} aria-hidden="true" />
          </div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#8b6500]">
            HTTP 404 • Not Found
          </p>
          <h1 className="font-display mt-2 text-3xl font-medium text-[#30291b]">
            Page or resource not found
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#70695d]">
            The requested SmartFarms route or farm resource does not exist or is
            outside your authorized scope.
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              href="/"
              className="sf-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Return to SmartFarms
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
