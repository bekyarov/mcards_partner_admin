"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Columns3, List, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/shared/status-badge";
import { createdDistributorsStorageKey, type CreatedDistributorRecord } from "@/lib/network-builder/prototype-created-distributors";
import { routes } from "@/lib/network-builder/routes";
import type { Application, Distributor, DistributorStatus } from "@/lib/network-builder/types";

type PipelineStage = "application_new" | "reviewing" | DistributorStatus;

type PipelineItem = {
  id: string;
  name: string;
  contact: string;
  type: Distributor["type"];
  stage: PipelineStage;
  source: "application" | "distributor";
  submittedAt: string;
  slug?: string;
};

const KANBAN_COLUMN_MIN_WIDTH_REM = 16.5;

const stages: { id: PipelineStage; label: string; description: string }[] = [
  { id: "application_new", label: "Application", description: "New inbound requests" },
  { id: "reviewing", label: "Review", description: "Being qualified" },
  { id: "draft", label: "Draft", description: "Self-serve setup" },
  { id: "pending_review", label: "Pending review", description: "Waiting approval" },
  { id: "provisioned", label: "Provisioned", description: "Built by partner" },
  { id: "invited", label: "Invited", description: "Owner handoff" },
  { id: "active", label: "Live", description: "Launched" },
  { id: "suspended", label: "Suspended", description: "Paused" },
];

export function DistributorPipeline({
  applications,
  distributors,
}: {
  applications: Application[];
  distributors: Distributor[];
}) {
  const [view, setView] = useState<"table" | "kanban">("table");
  const [query, setQuery] = useState("");
  const localDistributors = useLocalCreatedDistributors();
  const allDistributors = useMemo(() => {
    const fixtureSlugs = new Set(distributors.map((distributor) => distributor.slug));
    return [
      ...localDistributors.filter((distributor) => !fixtureSlugs.has(distributor.slug)),
      ...distributors,
    ];
  }, [distributors, localDistributors]);

  const items = useMemo<PipelineItem[]>(() => {
    const applicationItems = applications
      .filter((application) => application.status !== "rejected")
      .map((application) => ({
        id: application.id,
        name: application.company,
        contact: application.contact,
        type: application.desiredType,
        stage: (application.status === "reviewing" || application.status === "approved" ? "reviewing" : "application_new") as PipelineStage,
        source: "application" as const,
        submittedAt: application.submittedAt,
      }));

    const distributorItems = allDistributors.map((distributor) => ({
      id: distributor.id,
      name: distributor.name,
      contact: distributor.ownerEmail,
      type: distributor.type,
      stage: distributor.status,
      source: "distributor" as const,
      submittedAt: distributor.createdAt,
      slug: distributor.slug,
    }));

    return [...applicationItems, ...distributorItems];
  }, [allDistributors, applications]);

  const filteredItems = useMemo(() => {
    const term = query.toLowerCase();
    return items.filter((item) =>
      [item.name, item.contact, item.type, item.stage, item.source].join(" ").toLowerCase().includes(term),
    );
  }, [items, query]);

  return (
    <div className="space-y-4">
      <div>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative max-w-md flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              className="pl-9"
              placeholder="Search distributors, applications, contacts, status"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="inline-flex w-fit rounded-md border border-zinc-200 bg-white p-1">
            <button
              type="button"
              onClick={() => {
                setView("table");
              }}
              className={`inline-flex h-8 cursor-pointer items-center gap-2 rounded px-3 text-sm font-medium ${view === "table" ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-600"}`}
            >
              <List className="size-4" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setView("kanban")}
              className={`inline-flex h-8 cursor-pointer items-center gap-2 rounded px-3 text-sm font-medium ${view === "kanban" ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-600"}`}
            >
              <Columns3 className="size-4" />
              Kanban
            </button>
          </div>
        </div>
      </div>

      {view === "table" ? (
        <PipelineTable items={filteredItems} />
      ) : (
        <>
          <PipelineKanban items={filteredItems} />
        </>
      )}
    </div>
  );
}

function useLocalCreatedDistributors() {
  const snapshot = useSyncExternalStore(subscribeToCreatedDistributors, readCreatedDistributorSnapshot, () => "[]");

  return useMemo(() => {
    try {
      const records = JSON.parse(snapshot) as CreatedDistributorRecord[];
      return records.map((record) => record.distributor);
    } catch {
      return [];
    }
  }, [snapshot]);
}

function subscribeToCreatedDistributors(notify: () => void) {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === createdDistributorsStorageKey) notify();
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener(createdDistributorsStorageKey, notify);

  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(createdDistributorsStorageKey, notify);
  };
}

function readCreatedDistributorSnapshot() {
  return window.localStorage.getItem(createdDistributorsStorageKey) ?? "[]";
}

function PipelineTable({ items }: { items: PipelineItem[] }) {
  const router = useRouter();

  return (
    <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm shadow-zinc-200/70">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-white text-left text-xs uppercase tracking-[0.08em] text-zinc-500">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Source</th>
              <th className="px-4 py-3 font-medium">Stage</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Contact</th>
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.map((item) => (
              <tr
                key={`${item.source}-${item.id}`}
                className="cursor-pointer hover:bg-zinc-50/80"
                onClick={() => router.push(item.slug ? routes.distributorDetail(item.slug) : routes.applicationDetail(item.id))}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    router.push(item.slug ? routes.distributorDetail(item.slug) : routes.applicationDetail(item.id));
                  }
                }}
                tabIndex={0}
              >
                <td className="px-4 py-3 font-medium">{item.name}</td>
                <td className="px-4 py-3 capitalize text-zinc-600">{item.source}</td>
                <td className="px-4 py-3"><StageBadge stage={item.stage} /></td>
                <td className="px-4 py-3 capitalize text-zinc-600">{item.type}</td>
                <td className="px-4 py-3 text-zinc-600">{item.contact}</td>
                <td className="px-4 py-3 text-zinc-600">{item.submittedAt}</td>
                <td className="px-4 py-3">
                  {item.slug ? (
                    <div className="flex gap-2">
                      <Link className="cursor-pointer text-zinc-900 underline-offset-4 hover:underline" href={routes.distributorDetail(item.slug)} onClick={(event) => event.stopPropagation()}>Manage</Link>
                      <Link className="cursor-pointer text-zinc-600 underline-offset-4 hover:underline" href={routes.distributorAdmin(item.slug)} onClick={(event) => event.stopPropagation()}>Admin</Link>
                    </div>
                  ) : (
                    <Button asChild size="sm" variant="outline"><Link href={routes.applicationDetail(item.id)} onClick={(event) => event.stopPropagation()}>Manage</Link></Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function PipelineKanban({ items }: { items: PipelineItem[] }) {
  const router = useRouter();
  const boardMinWidth = `calc(${stages.length} * ${KANBAN_COLUMN_MIN_WIDTH_REM}rem + ${(stages.length - 1)} * 1rem)`;

  return (
    <div className="theme-scrollbar overflow-x-auto overscroll-x-contain pb-3" aria-label="Distributor pipeline kanban board">
      <div
        className="grid w-full snap-x snap-mandatory gap-4"
        style={{
          gridTemplateColumns: `repeat(${stages.length}, minmax(${KANBAN_COLUMN_MIN_WIDTH_REM}rem, 1fr))`,
          minWidth: boardMinWidth,
        }}
      >
        {stages.map((stage) => {
          const stageItems = items.filter((item) => item.stage === stage.id);
          return (
            <section
              key={stage.id}
              className="flex min-h-[28rem] snap-start flex-col overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 shadow-sm shadow-zinc-200/70"
            >
              <div className="shrink-0 border-b border-zinc-200 bg-white px-3 py-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="min-w-0 text-sm font-semibold leading-5">{stage.label}</h2>
                  <span className="rounded-md bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-600">{stageItems.length}</span>
                </div>
                <p className="mt-1 min-h-4 text-xs text-zinc-500">{stage.description}</p>
              </div>
              <div className="theme-scrollbar grid max-h-[calc(100vh-19rem)] min-h-0 flex-1 content-start gap-3 overflow-y-auto p-3">
                {stageItems.length ? stageItems.map((item) => (
                  <div
                    key={`${item.source}-${item.id}`}
                    className="min-w-0 cursor-pointer rounded-md border border-zinc-200 bg-white p-3 shadow-sm transition-colors hover:border-zinc-300 hover:bg-zinc-50"
                    onClick={() => router.push(item.slug ? routes.distributorDetail(item.slug) : routes.applicationDetail(item.id))}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        router.push(item.slug ? routes.distributorDetail(item.slug) : routes.applicationDetail(item.id));
                      }
                    }}
                    tabIndex={0}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 text-wrap break-words font-medium leading-5">{item.name}</p>
                      <StageBadge stage={item.stage} />
                    </div>
                    <p className="mt-2 text-xs capitalize text-zinc-500">{item.type}</p>
                    <p className="mt-1 break-all text-xs leading-5 text-zinc-500">{item.contact}</p>
                    <p className="mt-3 text-xs font-medium text-zinc-700">View profile</p>
                  </div>
                )) : (
                  <div className="rounded-md border border-dashed border-zinc-300 bg-white/70 p-3 text-xs text-zinc-500">No items</div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function StageBadge({ stage }: { stage: PipelineStage }) {
  if (stage === "application_new") {
    return <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">application</span>;
  }
  if (stage === "reviewing") {
    return <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-1 text-xs font-medium text-sky-800">reviewing</span>;
  }
  return <StatusBadge status={stage} />;
}
