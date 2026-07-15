import { Bell, CreditCard, QrCode, UserRound } from "lucide-react";
import { CardPreview } from "@/components/shared/card-preview";
import type { AppConfig, CardProduct, Distributor, Transaction } from "@/lib/network-builder/types";

export function PhoneAppPreview({
  distributor,
  appConfig,
  card,
  transactions,
}: {
  distributor: Distributor;
  appConfig: AppConfig;
  card: CardProduct;
  transactions: Transaction[];
}) {
  return (
    <div className="mx-auto w-full max-w-[390px] rounded-[32px] border-[10px] border-zinc-900 bg-zinc-950 shadow-2xl">
      <div className="min-h-[760px] overflow-hidden rounded-[22px] bg-white">
        <header className="px-5 pb-4 pt-5 text-white" style={{ backgroundColor: appConfig.theme.primary }}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-white/70">Distributor App</p>
              <h1 className="mt-1 text-xl font-semibold">{distributor.name}</h1>
            </div>
            <Bell className="size-5" />
          </div>
        </header>
        <main className="space-y-5 p-5">
          <CardPreview card={card} />
          <section className="grid grid-cols-2 gap-3">
            <div className="rounded-md border p-3">
              <p className="text-xs text-zinc-500">Balance</p>
              <p className="mt-1 text-xl font-semibold">$128.40</p>
            </div>
            <div className="rounded-md border p-3">
              <p className="text-xs text-zinc-500">Points</p>
              <p className="mt-1 text-xl font-semibold">2,480</p>
            </div>
          </section>
          <button className="flex h-12 w-full items-center justify-center gap-2 rounded-md text-sm font-semibold text-white" style={{ backgroundColor: appConfig.theme.secondary }}>
            <QrCode className="size-4" />
            Show QR code
          </button>
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Recent activity</h2>
              <span className="text-xs text-zinc-500">View all</span>
            </div>
            <div className="space-y-2">
              {transactions.slice(0, 3).map((transaction) => (
                <div key={transaction.id} className="flex items-center justify-between rounded-md border p-3 text-sm">
                  <div>
                    <p className="font-medium">{transaction.description}</p>
                    <p className="text-xs text-zinc-500">{transaction.createdAt}</p>
                  </div>
                  <p className="font-semibold">
                    {transaction.currency} {transaction.amount.toFixed(2)}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </main>
        <footer className="grid grid-cols-3 border-t bg-white text-xs text-zinc-500">
          <div className="grid place-items-center gap-1 py-3 text-zinc-950">
            <CreditCard className="size-4" />
            Card
          </div>
          <div className="grid place-items-center gap-1 py-3">
            <Bell className="size-4" />
            Activity
          </div>
          <div className="grid place-items-center gap-1 py-3">
            <UserRound className="size-4" />
            Profile
          </div>
        </footer>
      </div>
    </div>
  );
}
