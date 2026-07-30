"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Columns3,
  List,
  Loader2,
  PauseCircle,
  Play,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { VerticalIcon } from "@/components/admin/vertical-icon";
import { DistributorPipelineStageBadge } from "@/components/shared/distributor-pipeline-stage-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { routes } from "@/lib/network-builder/routes";
import type {
  GovernedDistributor,
  PartnerOrganizationManagementModel,
  DistributorPipelineStage,
} from "@/modules/organizations";

type View = "table" | "kanban";

const stages: Array<{
  id: DistributorPipelineStage;
  label: string;
  description: string;
}> = [
  { id: "provisioned", label: "Provisioned", description: "Setup created" },
  { id: "invited", label: "Invited", description: "Owner handoff" },
  { id: "ready", label: "Ready", description: "Launch checks passed" },
  { id: "active", label: "Live", description: "Operating distributors" },
  { id: "suspended", label: "Suspended", description: "Temporarily paused" },
  { id: "archived", label: "Archived", description: "Closed organizations" },
];

const verticalAvatarTones: Record<
  GovernedDistributor["verticalIconKey"],
  string
> = {
  building: "bg-slate-700",
  church: "bg-violet-700",
  graduation_cap: "bg-blue-700",
  heart_handshake: "bg-rose-700",
  hotel: "bg-sky-700",
  star: "bg-fuchsia-700",
  store: "bg-teal-700",
  trophy: "bg-amber-700",
  users: "bg-indigo-700",
};

export function DistributorPipeline({
  model,
}: {
  model: PartnerOrganizationManagementModel;
}) {
  const router = useRouter();
  const [view, setView] = useState<View>("table");
  const [query, setQuery] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);

  const items = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return model.distributors;
    return model.distributors.filter((distributor) =>
      [
        distributor.name,
        distributor.contactEmail,
        distributor.vertical,
        distributor.status,
        distributor.pipelineStage,
        distributor.launchState,
        distributor.readinessStatus,
        distributor.ownerInvitationStatus,
        distributor.defaultCurrency,
        distributor.timeZone,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [model.distributors, query]);

  async function changeStatus(
    distributorId: string,
    status: "active" | "suspended"
  ) {
    setPendingId(distributorId);
    try {
      const response = await fetch(
        `/api/v1/organizations/${model.partner.id}/distributors/${distributorId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": crypto.randomUUID(),
            "X-Request-ID": crypto.randomUUID(),
          },
          body: JSON.stringify({ status }),
        }
      );
      if (!response.ok) {
        toast.error("The Distributor status could not be changed.");
        return;
      }
      toast.success(
        status === "active"
          ? "Distributor reactivated"
          : "Distributor suspended"
      );
      router.refresh();
    } catch {
      toast.error("The Distributor status could not be changed.");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative max-w-md flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
          <Input
            className="pl-9"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search distributors, contacts, vertical, status"
            value={query}
          />
        </div>
        <div className="inline-flex w-fit rounded-md border border-zinc-200 bg-white p-1">
          <ViewButton
            active={view === "table"}
            icon={List}
            label="Table"
            onClick={() => setView("table")}
          />
          <ViewButton
            active={view === "kanban"}
            icon={Columns3}
            label="Kanban"
            onClick={() => setView("kanban")}
          />
        </div>
      </div>

      {view === "table" ? (
        <PipelineTable
          canSuspend={model.permissions.canSuspend}
          items={items}
          onChangeStatus={changeStatus}
          pendingId={pendingId}
        />
      ) : (
        <PipelineKanban
          canSuspend={model.permissions.canSuspend}
          items={items}
          onChangeStatus={changeStatus}
          pendingId={pendingId}
        />
      )}
    </div>
  );
}

function PipelineTable({
  canSuspend,
  items,
  onChangeStatus,
  pendingId,
}: {
  canSuspend: boolean;
  items: GovernedDistributor[];
  onChangeStatus: (
    distributorId: string,
    status: "active" | "suspended"
  ) => Promise<void>;
  pendingId: string | null;
}) {
  const router = useRouter();
  return (
    <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm shadow-zinc-200/70">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-sm">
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
          <tbody className="divide-y divide-zinc-200">
            {items.map((item) => {
              const detailHref = routes.distributorDetail(item.id);
              return (
                <tr
                  className="cursor-pointer hover:bg-zinc-50/80"
                  key={item.id}
                  onClick={() => router.push(detailHref)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      router.push(detailHref);
                    }
                  }}
                  onMouseEnter={() => router.prefetch(detailHref)}
                  tabIndex={0}
                >
                  <td className="px-4 py-3 font-medium text-zinc-950">
                    <DistributorIdentity distributor={item} />
                  </td>
                  <td className="px-4 py-3 text-zinc-600">Distributor</td>
                  <td className="px-4 py-3">
                    <DistributorPipelineStageBadge
                      stage={item.pipelineStage}
                    />
                  </td>
                  <td className="px-4 py-3 text-zinc-600">
                    {item.vertical}
                  </td>
                  <td className="px-4 py-3 text-zinc-600">
                    {item.contactEmail ?? "Not provided"}
                  </td>
                  <td className="px-4 py-3 text-zinc-600">
                    {item.createdAt.slice(0, 10)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={detailHref}
                          onClick={(event) => event.stopPropagation()}
                        >
                          Manage
                        </Link>
                      </Button>
                      {item.status === "active" ? (
                        <Link
                          className="text-zinc-600 underline-offset-4 hover:underline"
                          href={routes.distributorAdmin(item.id)}
                          onClick={(event) => event.stopPropagation()}
                        >
                          Admin
                        </Link>
                      ) : null}
                      {canSuspend && item.status !== "archived" ? (
                        <Button
                          aria-label={`${
                            item.status === "active" ? "Suspend" : "Reactivate"
                          } ${item.name}`}
                          disabled={pendingId !== null}
                          onClick={(event) => {
                            event.stopPropagation();
                            void onChangeStatus(
                              item.id,
                              item.status === "active" ? "suspended" : "active"
                            );
                          }}
                          size="icon-sm"
                          title={
                            item.status === "active" ? "Suspend" : "Reactivate"
                          }
                          variant="ghost"
                        >
                          {pendingId === item.id ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : item.status === "active" ? (
                            <PauseCircle className="size-4" />
                          ) : (
                            <Play className="size-4" />
                          )}
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!items.length ? (
        <div className="border-t p-10 text-center text-sm text-zinc-500">
          No matching governed Distributors.
        </div>
      ) : null}
    </section>
  );
}

function PipelineKanban({
  canSuspend,
  items,
  onChangeStatus,
  pendingId,
}: {
  canSuspend: boolean;
  items: GovernedDistributor[];
  onChangeStatus: (
    distributorId: string,
    status: "active" | "suspended"
  ) => Promise<void>;
  pendingId: string | null;
}) {
  const router = useRouter();
  return (
    <div
      aria-label="Distributor status board"
      className="theme-scrollbar overflow-x-auto overscroll-x-contain pb-3"
    >
      <div className="grid min-w-[1680px] grid-cols-6 gap-4">
        {stages.map((stage) => {
          const stageItems = items.filter(
            (item) => item.pipelineStage === stage.id
          );
          return (
            <section
              className="flex min-h-[28rem] flex-col overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 shadow-sm"
              key={stage.id}
            >
              <div className="border-b border-zinc-200 bg-white px-3 py-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">{stage.label}</h2>
                  <span className="rounded-md bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-600">
                    {stageItems.length}
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-500">
                  {stage.description}
                </p>
              </div>
              <div className="grid content-start gap-3 p-3">
                {stageItems.map((item) => (
                  <article
                    className="group relative overflow-hidden rounded-md border border-zinc-200 bg-white text-left shadow-sm transition-colors hover:border-zinc-300 hover:bg-zinc-50"
                    key={item.id}
                  >
                    <Link
                      className="block p-3 pr-12 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-950"
                      href={routes.distributorDetail(item.id)}
                      onMouseEnter={() =>
                        router.prefetch(routes.distributorDetail(item.id))
                      }
                    >
                      <span className="flex items-start justify-between gap-2">
                        <DistributorIdentity distributor={item} compact />
                        <DistributorPipelineStageBadge
                          stage={item.pipelineStage}
                        />
                      </span>
                      <span className="mt-2 block text-xs text-zinc-500">
                        {item.vertical}
                      </span>
                      <span className="mt-1 block break-all text-xs text-zinc-500">
                        {item.contactEmail ?? "No contact email"}
                      </span>
                      <span className="mt-2 block text-xs text-zinc-500">
                        Launch: {item.launchState.replaceAll("_", " ")}
                        {item.ownerInvitationStatus
                          ? ` · Invite: ${item.ownerInvitationStatus}`
                          : ""}
                      </span>
                      <span className="mt-3 block text-xs font-medium text-zinc-700">
                        View profile
                      </span>
                    </Link>
                    {canSuspend && item.status !== "archived" ? (
                      <Button
                        aria-label={`${
                          item.status === "active"
                            ? "Suspend"
                            : "Reactivate"
                        } ${item.name}`}
                        className="absolute bottom-2 right-2"
                        disabled={pendingId !== null}
                        onClick={() => {
                          void onChangeStatus(
                            item.id,
                            item.status === "active"
                              ? "suspended"
                              : "active"
                          );
                        }}
                        size="icon-sm"
                        title={
                          item.status === "active" ? "Suspend" : "Reactivate"
                        }
                        variant="ghost"
                      >
                        {pendingId === item.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : item.status === "active" ? (
                          <PauseCircle className="size-4" />
                        ) : (
                          <Play className="size-4" />
                        )}
                      </Button>
                    ) : null}
                  </article>
                ))}
                {!stageItems.length ? (
                  <div className="rounded-md border border-dashed border-zinc-300 bg-white/70 p-3 text-xs text-zinc-500">
                    No distributors
                  </div>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function DistributorIdentity({
  compact = false,
  distributor,
}: {
  compact?: boolean;
  distributor: GovernedDistributor;
}) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden="true"
        className={`grid shrink-0 place-items-center rounded-lg text-white shadow-sm ${
          compact ? "size-8" : "size-9"
        } ${verticalAvatarTones[distributor.verticalIconKey]}`}
      >
        <VerticalIcon
          className={compact ? "size-4" : "size-[18px]"}
          iconKey={distributor.verticalIconKey}
        />
      </span>
      <span className="min-w-0 truncate font-medium leading-5">
        {distributor.name}
      </span>
    </span>
  );
}

function ViewButton({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: typeof List;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      className={`inline-flex h-8 cursor-pointer items-center gap-2 rounded px-3 text-sm font-medium ${
        active ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-600"
      }`}
      onClick={onClick}
      type="button"
    >
      <Icon className="size-4" />
      {label}
    </button>
  );
}
