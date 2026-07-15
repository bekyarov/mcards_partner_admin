"use client";

import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocalList } from "@/components/prototype/use-local-list";
import type { Application } from "@/lib/network-builder/types";

export function ApplicationsManager({ initialApplications }: { initialApplications: Application[] }) {
  const { items, setItems, reset } = useLocalList<Application>("mcards-applications", initialApplications);

  const updateStatus = (id: string, status: Application["status"]) => {
    setItems(items.map((item) => item.id === id ? { ...item, status } : item));
  };

  return (
    <div className="rounded-md border bg-white">
      <div className="flex items-center justify-between gap-4 border-b p-4">
        <div><h2 className="font-semibold">Inbound applications</h2><p className="text-sm text-zinc-500">Review, approve, or reject assisted-path prospects.</p></div>
        <Button variant="outline" onClick={reset}><RotateCcw className="size-4" />Reset</Button>
      </div>
      {items.map((application) => (
        <div key={application.id} className="grid gap-4 border-b p-4 last:border-b-0 lg:grid-cols-[minmax(0,1fr)_220px]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium">{application.company}</p>
              <span className="rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">{application.status}</span>
            </div>
            <p className="mt-1 text-sm text-zinc-500">{application.contact} · {application.desiredType} · {application.submittedAt}</p>
            <p className="mt-3 text-sm leading-6 text-zinc-600">On approval this would create a provisioned distributor and start the invitation handoff.</p>
          </div>
          <div className="flex flex-wrap gap-2 lg:justify-end">
            <Button size="sm" variant="outline" onClick={() => updateStatus(application.id, "approved")}><CheckCircle2 className="size-4" />Approve</Button>
            <Button size="sm" variant="outline" onClick={() => updateStatus(application.id, "reviewing")}>Reviewing</Button>
            <Button size="sm" variant="outline" onClick={() => updateStatus(application.id, "rejected")}><XCircle className="size-4" />Reject</Button>
          </div>
        </div>
      ))}
    </div>
  );
}
