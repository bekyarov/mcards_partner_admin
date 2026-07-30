import type { CardProduct } from "@/lib/network-builder/types";
import {
  cardSurfaceStyle,
  isLightCardSurface,
} from "@/lib/network-builder/card-backgrounds";

export function CardPreview({ card }: { card: CardProduct }) {
  const isLight = isLightCardSurface(card.design);
  const foreground = isLight ? "#18181b" : card.design.textColor;

  return (
    <div
      className="relative aspect-[1.62/1] w-full max-w-[360px] overflow-hidden rounded-xl border border-black/10 p-5 shadow-sm"
      style={{
        ...cardSurfaceStyle(card.design),
        color: foreground,
      }}
    >
      <div className="relative flex h-full flex-col justify-between">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span
              className={`grid size-8 place-items-center rounded-md text-[10px] font-bold uppercase shadow-sm ${
                isLight ? "bg-black/8" : "bg-white/15"
              }`}
            >
              {card.design.logoMark ?? card.design.label.slice(0, 1)}
            </span>
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-[0.22em] opacity-60">mCards</p>
              <p className="mt-0.5 text-[11px] font-medium opacity-85">{card.design.label}</p>
            </div>
          </div>
          <div
            className={`grid size-7 place-items-center rounded-md text-[9px] font-semibold ${
              isLight ? "bg-black/8" : "bg-white/15"
            }`}
          >
            ID
          </div>
        </div>
        <div
          className={`border-t pt-3 ${
            isLight ? "border-black/10" : "border-white/15"
          }`}
        >
          <p className="font-mono text-sm font-medium tracking-[0.12em]">{card.design.numberPreview}</p>
          <div className="mt-3 flex items-end justify-between gap-3">
            <div>
              <p className="text-[8px] font-semibold uppercase tracking-[0.2em] opacity-45">Card</p>
              <p className="mt-1 text-[10px] font-medium opacity-75">{card.name}</p>
            </div>
            <div aria-label="Mastercard" className="flex -space-x-2">
              <span className="size-7 rounded-full bg-[#eb001b]" />
              <span className="size-7 rounded-full bg-[#f79e1b] opacity-95" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
