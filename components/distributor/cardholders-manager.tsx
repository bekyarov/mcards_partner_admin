"use client";

import { useMemo, useState } from "react";
import { Plus, RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLocalList } from "@/components/prototype/use-local-list";
import type { Cardholder, Distributor } from "@/lib/network-builder/types";

export function CardholdersManager({
  distributor,
  initialCardholders,
  memberSingular,
  memberPlural,
}: {
  distributor: Distributor;
  initialCardholders: Cardholder[];
  memberSingular: string;
  memberPlural: string;
}) {
  const [query, setQuery] = useState("");
  const [name, setName] = useState(`New ${capitalize(memberSingular)}`);
  const [email, setEmail] = useState(`new.${memberSingular}@example.com`);
  const { items, setItems, reset } = useLocalList<Cardholder>(`mcards-cardholders:${distributor.id}`, initialCardholders);

  const filtered = useMemo(() => {
    const term = query.toLowerCase();
    return items.filter((item) => [item.name, item.email, item.phone, item.status].join(" ").toLowerCase().includes(term));
  }, [items, query]);

  const addCardholder = () => {
    setItems([
      ...items,
      {
        id: `ch-${Date.now()}`,
        distributorId: distributor.id,
        name,
        email,
        phone: "+40 700 555 000",
        status: "invited",
      },
    ]);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="rounded-md border bg-white">
        <div className="flex flex-col gap-3 border-b p-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-semibold">{capitalize(memberPlural)}</h2>
            <p className="text-sm text-zinc-500">Search, inspect, and create {memberSingular} records.</p>
          </div>
          <div className="flex gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
              <Input className="pl-9" placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} />
            </div>
            <Button variant="outline" onClick={reset}><RotateCcw className="size-4" />Reset</Button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-left text-xs uppercase tracking-[0.08em] text-zinc-500">
              <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Issued</th></tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((cardholder) => (
                <tr key={cardholder.id}>
                  <td className="px-4 py-3 font-medium">{cardholder.name}</td>
                  <td className="px-4 py-3 text-zinc-600">{cardholder.email}<br />{cardholder.phone}</td>
                  <td className="px-4 py-3 capitalize">{cardholder.status}</td>
                  <td className="px-4 py-3 text-zinc-600">{cardholder.cardIssuedAt ?? "Not issued"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <aside className="rounded-md border bg-white p-4">
        <h2 className="font-semibold">Invite / create</h2>
        <div className="mt-4 grid gap-3">
          <label className="grid gap-2 text-sm font-medium">Name<Input value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label className="grid gap-2 text-sm font-medium">Email<Input value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <Button onClick={addCardholder}><Plus className="size-4" />Add {memberSingular}</Button>
        </div>
      </aside>
    </div>
  );
}

function capitalize(value: string) {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}
