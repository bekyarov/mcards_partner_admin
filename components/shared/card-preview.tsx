import type { CardProduct } from "@/lib/network-builder/types";

export function CardPreview({ card }: { card: CardProduct }) {
  return (
    <div
      className="aspect-[1.58/1] w-full max-w-[360px] rounded-lg p-5 shadow-sm"
      style={{
        background: `linear-gradient(135deg, ${card.design.gradientFrom}, ${card.design.gradientTo})`,
        color: card.design.textColor,
      }}
    >
      <div className="flex h-full flex-col justify-between">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] opacity-75">mCards</p>
            <p className="mt-2 text-xl font-semibold">{card.design.label}</p>
          </div>
          <div className="grid size-9 place-items-center rounded-md bg-white/20 text-xs font-semibold">ID</div>
        </div>
        <div>
          <p className="font-mono text-lg">{card.design.numberPreview}</p>
          <p className="mt-2 text-xs opacity-75">{card.name}</p>
        </div>
      </div>
    </div>
  );
}
