import { useState, type ReactNode } from "react";
import { ChevronRight, ImageIcon } from "lucide-react";
import { resolveApiAssetUrl } from "@/lib/api";
import { formatAdCurrency, formatAdEmiText, type AdEmiFrequency } from "@/lib/advertisements.functions";

export type HorizontalAdCardData = {
  title: string;
  description?: string | null;
  offer_label?: string | null;
  price_amount?: number | null;
  emi_amount?: number | null;
  emi_frequency?: AdEmiFrequency | null;
  repayment_tenure?: string | null;
  image_url?: string | null;
};

export function HorizontalAdCard({
  ad,
  imageNode,
  onClick,
  className = "",
}: {
  ad: HorizontalAdCardData;
  imageNode?: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  const offerLabel = ad.offer_label?.trim() || "";
  const description = ad.description?.trim() || "";
  const priceText = formatAdCurrency(ad.price_amount);
  const emiText = formatAdEmiText(ad.emi_amount, ad.emi_frequency);
  const tenureText = ad.repayment_tenure?.trim() || "";
  const resolvedImageUrl = resolveApiAssetUrl(ad.image_url);
  const [imgFailed, setImgFailed] = useState(false);

  const inner = (
    <div className="flex h-full w-full items-stretch gap-2.5 overflow-hidden">
      {/* Left section — 33.33% width */}
      <div className="flex w-1/3 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-100 bg-slate-50/70 p-1.5">
        {imageNode ? (
          imageNode
        ) : resolvedImageUrl && !imgFailed ? (
          <img
            src={resolvedImageUrl}
            alt={ad.title || "Advertisement"}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-auto max-h-full w-auto max-w-full object-contain"
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-1 text-slate-400">
            <ImageIcon className="size-5" />
            <span className="text-[10px]">No image</span>
          </div>
        )}
      </div>

      {/* Right section — 66.67% width */}
      <div className="flex w-2/3 min-w-0 flex-col justify-between py-0.5 text-left">
        <div className="min-w-0 space-y-1">
          {offerLabel && (
            <span className="inline-block max-w-full truncate rounded-full border border-indigo-100 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold leading-tight text-indigo-700">
              {offerLabel}
            </span>
          )}
          <h3 className="truncate text-[14px] font-semibold leading-[18px] text-[#0B1C30]">
            {ad.title || "Advertisement Title"}
          </h3>
          {description && (
            <p className="line-clamp-2 text-[12px] leading-[15px] text-[#434655]">
              {description}
            </p>
          )}
        </div>

        <div className="flex min-w-0 items-end justify-between gap-2 pt-1">
          <div className="min-w-0 space-y-0.5">
            {priceText && (
              <p className="truncate text-[20px] font-bold leading-none tracking-tight text-[#0B1C30] tabular-nums">
                {priceText}
              </p>
            )}
            {emiText && (
              <p className="truncate text-[13px] font-semibold leading-tight text-[#059669] tabular-nums">
                EMI: {emiText}
              </p>
            )}
            {tenureText && (
              <p className="truncate text-[11px] leading-tight text-[#434655]">
                {tenureText}
              </p>
            )}
          </div>

          <span className="inline-flex shrink-0 self-end items-center gap-0.5 whitespace-nowrap text-[11px] font-semibold text-[#1D4ED8]">
            View Details
            <ChevronRight className="size-3.5" />
          </span>
        </div>
      </div>
    </div>
  );

  const baseCls =
    `block h-[145px] w-full overflow-hidden rounded-[12px] border border-slate-200 bg-white p-[10px] shadow-xs transition-colors ${
      onClick ? "cursor-pointer hover:bg-[#F8FAFF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]" : ""
    } ${className}`.trim();

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseCls}>
        {inner}
      </button>
    );
  }

  return <div className={baseCls}>{inner}</div>;
}
