"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  useEdgesState,
  useNodesState,
} from "@xyflow/react";
import {
  Activity,
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeDollarSign,
  CalendarDays,
  CircleDollarSign,
  CreditCard,
  GitBranch,
  Lightbulb,
  Maximize2,
  Minus,
  Network,
  Plus,
  Sparkles,
  Store,
  Target,
  TrendingUp,
  UserRound,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { PaygraphParticipant } from "@/lib/network-builder/paygraph";
import type { Distributor, Merchant, Transaction } from "@/lib/network-builder/types";
import { cn } from "@/lib/utils";

type TransactionCategory = "Earn" | "Redemption" | "Purchase" | "Adjustment";
type GraphNodeKind = "merchant" | "transaction" | "user";

type PaygraphNodeData = {
  kind: GraphNodeKind;
  label: string;
  caption: string;
  color: string;
  category?: TransactionCategory;
  amount?: number;
  currency?: string;
  compact?: boolean;
  degree?: number;
  showLabel?: boolean;
  sourcePosition?: Position;
  targetPosition?: Position;
  details: { label: string; value: string }[];
};

type PaygraphNode = Node<PaygraphNodeData, "paygraph">;

const nodeTypes = { paygraph: PaygraphNodeView };

type PaygraphDataset = {
  transactions: Transaction[];
  participants: PaygraphParticipant[];
  merchants: Merchant[];
};

type MerchantOverlap = {
  first: Merchant;
  second: Merchant;
  sharedCardholders: number;
  overlapRate: number;
};

type PartnerInsights = {
  cardholderCount: number;
  multiMerchantCount: number;
  multiMerchantRate: number;
  averageMerchantRelationships: number;
  merchantOverlaps: MerchantOverlap[];
  rewardReturnCount: number;
  rewardReturnRate: number;
  highValueSpendShare: number;
  topSpendDay: string;
  topSpendDayShare: number;
  categoryBridge: {
    label: string;
    cardholderCount: number;
  } | null;
};

export type PaygraphActivitySummary = {
  distributorId: string;
  transactionCount: number;
  participantCount: number;
  merchantCount: number;
  volume: number;
  currency: string;
  datasetBaseUrl?: string;
};

const categoryColors: Record<TransactionCategory, string> = {
  Earn: "#0f766e",
  Redemption: "#7c3aed",
  Purchase: "#2563eb",
  Adjustment: "#b45309",
};

const merchantCategoryColors: Record<Merchant["category"], string> = {
  donation: "#be185d",
  entertainment: "#0369a1",
  events: "#6d28d9",
  food_and_beverage: "#c2410c",
  grocery: "#15803d",
  retail: "#4338ca",
  services: "#0f766e",
};

export function PaygraphExplorer({
  distributors,
  transactions,
  participants,
  merchants,
  activity,
}: {
  distributors: Distributor[];
  transactions: Transaction[];
  participants: PaygraphParticipant[];
  merchants: Merchant[];
  activity: PaygraphActivitySummary[];
}) {
  const activityByDistributor = useMemo(
    () => new Map(activity.map((summary) => [summary.distributorId, summary])),
    [activity],
  );
  const distributorsWithActivity = useMemo(
    () =>
      distributors.filter((distributor) =>
        Boolean(activityByDistributor.get(distributor.id)?.transactionCount),
      ),
    [activityByDistributor, distributors],
  );
  const [distributorId, setDistributorId] = useState(
    distributorsWithActivity.find(({ slug }) => slug === "home-depot-card")
      ?.id ??
      distributorsWithActivity[0]?.id ??
      distributors[0]?.id ??
      "",
  );
  const selectedDistributor =
    distributors.find((distributor) => distributor.id === distributorId) ??
    distributors[0];
  const selectedSummary = activityByDistributor.get(
    selectedDistributor?.id ?? "",
  );
  const [remoteDatasets, setRemoteDatasets] = useState<
    Record<string, PaygraphDataset>
  >({});
  const [datasetError, setDatasetError] = useState<string | null>(null);

  useEffect(() => {
    if (
      !selectedDistributor ||
      !selectedSummary?.datasetBaseUrl ||
      remoteDatasets[selectedDistributor.id]
    ) {
      return;
    }

    const controller = new AbortController();
    const baseUrl = selectedSummary.datasetBaseUrl;

    Promise.all([
      fetch(`${baseUrl}/transactions.csv`, { signal: controller.signal }).then(
        requireCsvResponse,
      ),
      fetch(`${baseUrl}/users.csv`, { signal: controller.signal }).then(
        requireCsvResponse,
      ),
      fetch(`${baseUrl}/merchants.csv`, { signal: controller.signal }).then(
        requireCsvResponse,
      ),
    ])
      .then(([transactionCsv, participantCsv, merchantCsv]) => {
        const dataset = parsePaygraphDataset(
          selectedDistributor.id,
          transactionCsv,
          participantCsv,
          merchantCsv,
        );
        setRemoteDatasets((current) => ({
          ...current,
          [selectedDistributor.id]: dataset,
        }));
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setDatasetError(
          error instanceof Error ? error.message : "Unable to load graph data.",
        );
      });

    return () => controller.abort();
  }, [remoteDatasets, selectedDistributor, selectedSummary?.datasetBaseUrl]);

  const selectedDataset =
    remoteDatasets[selectedDistributor?.id ?? ""] ??
    (!selectedSummary?.datasetBaseUrl
      ? {
          transactions: transactions.filter(
            (transaction) =>
              transaction.distributorId === selectedDistributor?.id,
          ),
          participants: participants.filter(
            (participant) =>
              participant.distributorId === selectedDistributor?.id,
          ),
          merchants: merchants.filter(
            (merchant) => merchant.distributorId === selectedDistributor?.id,
          ),
        }
      : undefined);
  const selectedTransactions = selectedDataset?.transactions ?? [];
  const selectedParticipantIds = new Set(
    selectedTransactions.map((transaction) => transaction.cardholderId),
  );
  const selectedParticipants = (selectedDataset?.participants ?? []).filter((participant) =>
    selectedParticipantIds.has(participant.id),
  );
  const selectedMerchantIds = new Set(
    selectedTransactions.map((transaction) => transaction.merchantId),
  );
  const selectedMerchants = (selectedDataset?.merchants ?? []).filter((merchant) =>
    selectedMerchantIds.has(merchant.id),
  );
  const volume =
    selectedSummary?.volume ??
    selectedTransactions.reduce(
      (sum, transaction) => sum + transaction.amount,
      0,
    );
  const currency =
    selectedSummary?.currency ?? selectedTransactions[0]?.currency ?? "USD";
  const transactionCount =
    selectedSummary?.transactionCount ?? selectedTransactions.length;
  const participantCount =
    selectedSummary?.participantCount ?? selectedParticipants.length;
  const merchantCount =
    selectedSummary?.merchantCount ?? selectedMerchants.length;
  const partnerInsights = buildPartnerInsights(
    selectedTransactions,
    selectedMerchants,
  );

  if (!selectedDistributor) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center">
        <Network className="mx-auto size-8 text-zinc-400" />
        <p className="mt-3 font-medium">No distributors available</p>
        <p className="mt-1 text-sm text-zinc-500">
          Add a distributor before exploring transaction relationships.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Transaction volume"
          value={formatMoney(volume, currency)}
          detail={`${transactionCount} connected events`}
        />
        <Metric
          label="Anonymized users"
          value={String(participantCount)}
          detail="PII excluded from the graph"
        />
        <Metric
          label="Connected merchants"
          value={String(merchantCount)}
          detail="Locations with ledger activity"
        />
        <Metric
          label="Average transaction"
          value={formatMoney(
            transactionCount
              ? volume / transactionCount
              : 0,
            currency,
          )}
          detail="Across the selected distributor"
        />
      </section>

      {partnerInsights.cardholderCount ? (
        <PartnerIntelligence
          distributor={selectedDistributor}
          insights={partnerInsights}
        />
      ) : null}

      <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm shadow-zinc-200/70">
        <div className="flex flex-col gap-4 border-b border-zinc-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold">Transaction network</p>
            <p className="mt-0.5 text-xs text-zinc-500">
              Every relationship runs from an anonymized user through a transaction to a merchant.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-xs font-medium text-zinc-500 sm:inline">
              Distributor
            </span>
            <Select
              value={selectedDistributor.id}
              onValueChange={(value) => {
                setDatasetError(null);
                setDistributorId(value);
              }}
            >
              <SelectTrigger
                aria-label="Select a distributor"
                className="w-full min-w-56 sm:w-64"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {distributors.map((distributor) => {
                  const count =
                    activityByDistributor.get(distributor.id)
                      ?.transactionCount ?? 0;
                  return (
                    <SelectItem key={distributor.id} value={distributor.id}>
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: distributor.brand.primary }}
                      />
                      <span>{distributor.name}</span>
                      <span className="ml-auto text-xs text-zinc-400">
                        {count}
                      </span>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
        </div>

        {selectedDataset && selectedTransactions.length ? (
          <GraphCanvas
            key={selectedDistributor.id}
            distributor={selectedDistributor}
            transactions={selectedTransactions}
            participants={selectedParticipants}
            merchants={selectedMerchants}
          />
        ) : datasetError ? (
          <GraphState
            icon={X}
            title="Graph data could not be loaded"
            description={datasetError}
          />
        ) : selectedSummary?.datasetBaseUrl ? (
          <GraphState
            icon={Network}
            title="Loading transaction network"
            description="Fetching the compact graph dataset…"
          />
        ) : (
          <div className="grid min-h-[620px] place-items-center bg-zinc-50 px-6 text-center">
            <div>
              <span className="mx-auto grid size-12 place-items-center rounded-full border border-zinc-200 bg-white shadow-sm">
                <Network className="size-5 text-zinc-500" />
              </span>
              <p className="mt-4 font-medium text-zinc-950">No activity to map yet</p>
              <p className="mt-1 max-w-sm text-sm leading-6 text-zinc-500">
                {selectedDistributor.name} has no transactions in the current
                ledger. Choose another distributor to explore its graph.
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function GraphCanvas({
  distributor,
  transactions,
  participants,
  merchants,
}: {
  distributor: Distributor;
  transactions: Transaction[];
  participants: PaygraphParticipant[];
  merchants: Merchant[];
}) {
  const [focusedMerchantId, setFocusedMerchantId] = useState<string | null>(
    null,
  );

  if (transactions.length > 120 && !focusedMerchantId) {
    return (
      <DenseOverview
        distributor={distributor}
        transactions={transactions}
        participants={participants}
        merchants={merchants}
        onMerchantSelect={setFocusedMerchantId}
      />
    );
  }

  const focusedTransactions = focusedMerchantId
    ? transactions.filter(
        (transaction) => transaction.merchantId === focusedMerchantId,
      )
    : transactions;
  const focusedParticipantIds = new Set(
    focusedTransactions.map((transaction) => transaction.cardholderId),
  );
  const focusedParticipants = participants.filter((participant) =>
    focusedParticipantIds.has(participant.id),
  );
  const focusedMerchants = focusedMerchantId
    ? merchants.filter((merchant) => merchant.id === focusedMerchantId)
    : merchants;

  return (
    <CardGraphCanvas
      distributor={distributor}
      transactions={focusedTransactions}
      participants={focusedParticipants}
      merchants={focusedMerchants}
      onBack={
        focusedMerchantId ? () => setFocusedMerchantId(null) : undefined
      }
    />
  );
}

function CardGraphCanvas({
  distributor,
  transactions,
  participants,
  merchants,
  onBack,
}: {
  distributor: Distributor;
  transactions: Transaction[];
  participants: PaygraphParticipant[];
  merchants: Merchant[];
  onBack?: () => void;
}) {
  const graph = useMemo(
    () => buildGraph(transactions, participants, merchants),
    [merchants, participants, transactions],
  );
  const [nodes, , onNodesChange] = useNodesState<PaygraphNode>(graph.nodes);
  const [edges, , onEdgesChange] = useEdgesState(graph.edges);
  const [selectedNode, setSelectedNode] = useState<PaygraphNode | null>(null);

  return (
    <div className="relative h-[620px] bg-zinc-50 lg:h-[680px]">
      <ReactFlow<PaygraphNode, Edge>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={(_, node) => setSelectedNode(node)}
        onPaneClick={() => setSelectedNode(null)}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1.15 }}
        minZoom={0.35}
        maxZoom={1.8}
        nodesConnectable={false}
        deleteKeyCode={null}
        colorMode="light"
        onlyRenderVisibleElements
        panOnScroll
        selectionOnDrag={false}
        proOptions={{ hideAttribution: true }}
        aria-label={`Transaction graph for ${distributor.name}`}
      >
        <Background
          color="#d4d4d8"
          gap={22}
          size={1}
          variant={BackgroundVariant.Dots}
        />
        <Controls
          className="!overflow-hidden !rounded-lg !border-zinc-200 !bg-white !shadow-sm [&_button]:!border-zinc-200 [&_button]:!bg-white [&_button]:!fill-zinc-600 [&_button:hover]:!bg-zinc-50"
          position="bottom-left"
          showInteractive={false}
          aria-label="Graph zoom controls"
        />
        <MiniMap
          className="!overflow-hidden !rounded-lg !border !border-zinc-200 !bg-white !shadow-sm"
          position="bottom-right"
          pannable
          zoomable
          nodeColor={(node) =>
            (node as PaygraphNode).data.color ?? "#71717a"
          }
          maskColor="rgb(244 244 245 / 0.72)"
          bgColor="#ffffff"
          aria-label="Graph overview"
        />
      </ReactFlow>

      <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap gap-2">
        {onBack ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="pointer-events-auto h-7 rounded-full bg-white/95 px-2.5 text-[11px] shadow-sm backdrop-blur"
            onClick={onBack}
          >
            <ArrowLeft className="size-3" />
            Full network
          </Button>
        ) : null}
        {Object.entries(categoryColors).map(([label, color]) => (
          <span
            key={label}
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-zinc-700 shadow-sm backdrop-blur"
          >
            <span className="size-1.5 rounded-full" style={{ backgroundColor: color }} />
            {label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-zinc-700 shadow-sm backdrop-blur">
          <Store className="size-3 text-zinc-500" />
          Merchant
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-zinc-700 shadow-sm backdrop-blur">
          <UserRound className="size-3 text-zinc-500" />
          Anonymized user
        </span>
      </div>

      {selectedNode ? (
        <NodeInspector node={selectedNode} onClose={() => setSelectedNode(null)} />
      ) : (
        <div className="pointer-events-none absolute bottom-4 left-1/2 hidden -translate-x-1/2 rounded-full border border-zinc-200 bg-white/95 px-3 py-1.5 text-xs text-zinc-500 shadow-sm backdrop-blur sm:block">
          Click a node to inspect its details
        </div>
      )}
    </div>
  );
}

type DenseMerchantPoint = {
  id: string;
  label: string;
  color: string;
  x: number;
  y: number;
  radius: number;
  transactionCount: number;
};

type DensePoint = {
  id?: string;
  label?: string;
  x: number;
  y: number;
  color: string;
};

type DenseTransactionPoint = DensePoint & {
  label: string;
  userX: number;
  userY: number;
  merchantX: number;
  merchantY: number;
};

type DenseLayout = {
  merchants: DenseMerchantPoint[];
  users: DensePoint[];
  transactions: DenseTransactionPoint[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
};

type CanvasView = {
  panX: number;
  panY: number;
  zoom: number;
};

type DenseFidelity = "clusters" | "relationships" | "transactions" | "details";

const initialCanvasView: CanvasView = { panX: 0, panY: 0, zoom: 1 };
const denseMiniMapSize = { width: 176, height: 92 };

function DenseOverview({
  distributor,
  transactions,
  participants,
  merchants,
  onMerchantSelect,
}: {
  distributor: Distributor;
  transactions: Transaction[];
  participants: PaygraphParticipant[];
  merchants: Merchant[];
  onMerchantSelect: (merchantId: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{
    lastX: number;
    lastY: number;
    distance: number;
  } | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 1200, height: 680 });
  const [view, setView] = useState<CanvasView>(initialCanvasView);
  const [isPanning, setIsPanning] = useState(false);
  const [hoveredMerchantId, setHoveredMerchantId] = useState<string | null>(
    null,
  );
  const [merchantId, setMerchantId] = useState("");
  const layout = useMemo(
    () => buildCanvasLayout(transactions, participants, merchants),
    [merchants, participants, transactions],
  );
  const screenMerchants = useMemo(
    () =>
      layout.merchants.map((merchant) => ({
        ...merchant,
        ...projectCanvasPoint(merchant, layout.bounds, canvasSize, view),
      })),
    [canvasSize, layout, view],
  );
  const fidelity = getDenseFidelity(view.zoom);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resizeObserver = new ResizeObserver(([entry]) => {
      const width = Math.max(1, Math.round(entry.contentRect.width));
      const height = Math.max(1, Math.round(entry.contentRect.height));
      setCanvasSize((current) =>
        current.width === width && current.height === height
          ? current
          : { width, height },
      );
    });
    resizeObserver.observe(canvas);
    return () => resizeObserver.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvasSize.width * pixelRatio);
    canvas.height = Math.round(canvasSize.height * pixelRatio);
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) return;

    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    drawDenseGraph(
      context,
      layout,
      canvasSize,
      view,
      hoveredMerchantId,
      distributor.brand.primary,
    );
  }, [
    canvasSize,
    distributor.brand.primary,
    hoveredMerchantId,
    layout,
    view,
  ]);

  const getMerchantAtPointer = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      const bounds = event.currentTarget.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      const y = event.clientY - bounds.top;
      let closest: (DenseMerchantPoint & { x: number; y: number }) | null = null;
      let closestDistance = Number.POSITIVE_INFINITY;

      for (const merchant of screenMerchants) {
        const distance = Math.hypot(merchant.x - x, merchant.y - y);
        if (
          distance <= Math.max(merchant.radius + 8, 14) &&
          distance < closestDistance
        ) {
          closest = merchant;
          closestDistance = distance;
        }
      }

      return closest;
    },
    [screenMerchants],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      if (dragRef.current) {
        const deltaX = event.clientX - dragRef.current.lastX;
        const deltaY = event.clientY - dragRef.current.lastY;
        dragRef.current.lastX = event.clientX;
        dragRef.current.lastY = event.clientY;
        dragRef.current.distance += Math.hypot(deltaX, deltaY);
        setView((current) => ({
          ...current,
          panX: current.panX + deltaX,
          panY: current.panY + deltaY,
        }));
        return;
      }

      const nextMerchant = getMerchantAtPointer(event);
      const nextId = nextMerchant?.id ?? null;
      if (nextId !== hoveredMerchantId) setHoveredMerchantId(nextId);
    },
    [getMerchantAtPointer, hoveredMerchantId],
  );

  const zoomAt = useCallback(
    (screenX: number, screenY: number, factor: number) => {
      setView((current) => {
        const nextZoom = Math.min(4, Math.max(0.55, current.zoom * factor));
        if (nextZoom === current.zoom) return current;
        const centerX = canvasSize.width / 2;
        const centerY = canvasSize.height / 2;
        const graphX =
          (screenX - centerX - current.panX) / current.zoom;
        const graphY =
          (screenY - centerY - current.panY) / current.zoom;
        return {
          zoom: nextZoom,
          panX: screenX - centerX - graphX * nextZoom,
          panY: screenY - centerY - graphY * nextZoom,
        };
      });
    },
    [canvasSize],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const bounds = canvas.getBoundingClientRect();
      zoomAt(
        event.clientX - bounds.left,
        event.clientY - bounds.top,
        Math.exp(-event.deltaY * 0.0015),
      );
    };
    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", handleWheel);
  }, [zoomAt]);

  return (
    <div className="relative h-[620px] overflow-hidden bg-zinc-50 lg:h-[680px]">
      <canvas
        ref={canvasRef}
        className={cn(
          "block size-full touch-none",
          isPanning
            ? "cursor-grabbing"
            : hoveredMerchantId
              ? "cursor-pointer"
              : "cursor-grab",
        )}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          dragRef.current = {
            lastX: event.clientX,
            lastY: event.clientY,
            distance: 0,
          };
          setIsPanning(true);
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => {
          const drag = dragRef.current;
          dragRef.current = null;
          setIsPanning(false);
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
          if (drag && drag.distance < 4) {
            const selectedMerchant = getMerchantAtPointer(event);
            if (selectedMerchant) onMerchantSelect(selectedMerchant.id);
          }
        }}
        onPointerCancel={() => {
          dragRef.current = null;
          setIsPanning(false);
        }}
        onPointerLeave={() => {
          if (!dragRef.current) setHoveredMerchantId(null);
        }}
        aria-label={`Compact transaction graph for ${distributor.name}`}
      />

      <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap gap-2">
        {Object.entries(categoryColors).map(([label, color]) => (
          <span
            key={label}
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-zinc-700 shadow-sm backdrop-blur"
          >
            <span
              className="size-1.5 rounded-full"
              style={{ backgroundColor: color }}
            />
            {label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-zinc-700 shadow-sm backdrop-blur">
          <Store className="size-3 text-zinc-500" />
          Merchant hub
        </span>
      </div>

      <div className="absolute right-4 top-4 w-64">
        <Select
          value={merchantId}
          onValueChange={(value) => {
            setMerchantId(value);
            onMerchantSelect(value);
          }}
        >
          <SelectTrigger className="border-zinc-200 bg-white/95 text-xs shadow-sm backdrop-blur">
            <SelectValue placeholder="Open merchant cards…" />
          </SelectTrigger>
          <SelectContent align="end">
            {merchants.map((merchant) => (
              <SelectItem key={merchant.id} value={merchant.id}>
                {merchant.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="absolute bottom-4 left-4 flex flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-none border-b border-zinc-200"
          onClick={() =>
            zoomAt(canvasSize.width / 2, canvasSize.height / 2, 1.3)
          }
          aria-label="Zoom in"
        >
          <Plus className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-none border-b border-zinc-200"
          onClick={() =>
            zoomAt(canvasSize.width / 2, canvasSize.height / 2, 1 / 1.3)
          }
          aria-label="Zoom out"
        >
          <Minus className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-none"
          onClick={() => setView(initialCanvasView)}
          aria-label="Fit graph to view"
        >
          <Maximize2 className="size-3.5" />
        </Button>
      </div>

      <DenseMiniMap
        layout={layout}
        mainSize={canvasSize}
        view={view}
        onViewChange={setView}
      />

      <div className="pointer-events-none absolute bottom-4 right-[212px] hidden rounded-full border border-zinc-200 bg-white/95 px-2.5 py-1 text-[10px] font-medium text-zinc-600 shadow-sm backdrop-blur md:block">
        {getFidelityLabel(fidelity)} · {Math.round(view.zoom * 100)}%
      </div>

      <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-zinc-200 bg-white/95 px-3 py-1.5 text-xs text-zinc-500 shadow-sm backdrop-blur">
        Drag to pan · scroll to change detail · click a merchant for cards
      </div>
    </div>
  );
}

function DenseMiniMap({
  layout,
  mainSize,
  view,
  onViewChange,
}: {
  layout: DenseLayout;
  mainSize: { width: number; height: number };
  view: CanvasView;
  onViewChange: (view: CanvasView) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const size = denseMiniMapSize;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const pixelRatio = 2;
    canvas.width = size.width * pixelRatio;
    canvas.height = size.height * pixelRatio;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, size.width, size.height);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, size.width, size.height);

    layout.users.forEach((user) => {
      const point = projectCanvasPoint(
        user,
        layout.bounds,
        size,
        initialCanvasView,
        7,
      );
      context.fillStyle = "#a1a1aa";
      context.fillRect(point.x - 0.6, point.y - 0.6, 1.2, 1.2);
    });
    layout.merchants.forEach((merchant) => {
      const point = projectCanvasPoint(
        merchant,
        layout.bounds,
        size,
        initialCanvasView,
        7,
      );
      context.beginPath();
      context.arc(point.x, point.y, 2, 0, Math.PI * 2);
      context.fillStyle = merchant.color;
      context.fill();
    });

    const topLeft = unprojectCanvasPoint(
      { x: 0, y: 0 },
      layout.bounds,
      mainSize,
      view,
    );
    const bottomRight = unprojectCanvasPoint(
      { x: mainSize.width, y: mainSize.height },
      layout.bounds,
      mainSize,
      view,
    );
    const miniTopLeft = projectCanvasPoint(
      topLeft,
      layout.bounds,
      size,
      initialCanvasView,
      7,
    );
    const miniBottomRight = projectCanvasPoint(
      bottomRight,
      layout.bounds,
      size,
      initialCanvasView,
      7,
    );
    context.fillStyle = "rgb(24 24 27 / 0.08)";
    context.strokeStyle = "#71717a";
    context.lineWidth = 1;
    context.fillRect(
      miniTopLeft.x,
      miniTopLeft.y,
      miniBottomRight.x - miniTopLeft.x,
      miniBottomRight.y - miniTopLeft.y,
    );
    context.strokeRect(
      miniTopLeft.x,
      miniTopLeft.y,
      miniBottomRight.x - miniTopLeft.x,
      miniBottomRight.y - miniTopLeft.y,
    );
  }, [layout, mainSize, size, view]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute bottom-4 right-4 h-[92px] w-44 cursor-crosshair rounded-lg border border-zinc-200 bg-white shadow-sm"
      onPointerDown={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const miniPoint = {
          x: event.clientX - bounds.left,
          y: event.clientY - bounds.top,
        };
        const worldPoint = unprojectCanvasPoint(
          miniPoint,
          layout.bounds,
          size,
          initialCanvasView,
          7,
        );
        const basePoint = projectCanvasPoint(
          worldPoint,
          layout.bounds,
          mainSize,
          initialCanvasView,
        );
        onViewChange({
          ...view,
          panX: -(basePoint.x - mainSize.width / 2) * view.zoom,
          panY: -(basePoint.y - mainSize.height / 2) * view.zoom,
        });
      }}
      aria-label="Graph minimap; click to reposition the viewport"
    />
  );
}

function drawDenseGraph(
  context: CanvasRenderingContext2D,
  layout: DenseLayout,
  canvasSize: { width: number; height: number },
  view: CanvasView,
  hoveredMerchantId: string | null,
  brandColor: string,
) {
  context.fillStyle = "#fafafa";
  context.fillRect(0, 0, canvasSize.width, canvasSize.height);
  drawDotGrid(context, canvasSize);

  const project = (point: { x: number; y: number }) =>
    projectCanvasPoint(point, layout.bounds, canvasSize, view);
  const fidelity = getDenseFidelity(view.zoom);
  const isVisible = (point: { x: number; y: number }, margin = 40) =>
    point.x >= -margin &&
    point.x <= canvasSize.width + margin &&
    point.y >= -margin &&
    point.y <= canvasSize.height + margin;

  context.lineCap = "round";
  if (fidelity !== "clusters") {
    layout.transactions.forEach((transaction) => {
      const user = project({ x: transaction.userX, y: transaction.userY });
      const node = project(transaction);
      const merchant = project({
        x: transaction.merchantX,
        y: transaction.merchantY,
      });
      if (!isVisible(user) && !isVisible(node) && !isVisible(merchant)) return;
      context.beginPath();
      context.moveTo(user.x, user.y);
      if (fidelity === "relationships") {
        context.lineTo(merchant.x, merchant.y);
      } else {
        context.lineTo(node.x, node.y);
        context.lineTo(merchant.x, merchant.y);
      }
      context.strokeStyle = `${transaction.color}${fidelity === "relationships" ? "25" : "35"}`;
      context.lineWidth = fidelity === "relationships" ? 0.55 : 0.8;
      context.stroke();
    });

    if (fidelity === "transactions" || fidelity === "details") {
      layout.transactions.forEach((transaction, index) => {
        const point = project(transaction);
        if (!isVisible(point)) return;
        context.beginPath();
        context.arc(point.x, point.y, fidelity === "details" ? 2.2 : 1.5, 0, Math.PI * 2);
        context.fillStyle = transaction.color;
        context.fill();
        if (fidelity === "details" && index % 12 === 0) {
          drawCanvasLabel(context, transaction.label, point.x + 5, point.y);
        }
      });
    }

    layout.users.forEach((user, index) => {
      const point = project(user);
      if (!isVisible(point)) return;
      context.beginPath();
      context.arc(point.x, point.y, fidelity === "details" ? 3 : 2.2, 0, Math.PI * 2);
      context.fillStyle = "#71717a";
      context.fill();
      if (fidelity === "details" && user.label && index % 8 === 0) {
        drawCanvasLabel(context, user.label, point.x + 6, point.y);
      }
    });
  }

  layout.merchants.forEach((merchant, index) => {
    const point = project(merchant);
    if (!isVisible(point, 100)) return;
    const hovered = merchant.id === hoveredMerchantId;
    context.beginPath();
    context.arc(
      point.x,
      point.y,
      merchant.radius + (hovered ? 3 : 0),
      0,
      Math.PI * 2,
    );
    context.fillStyle = hovered ? brandColor : merchant.color;
    context.fill();
    context.lineWidth = hovered ? 3 : 1.5;
    context.strokeStyle = "#ffffff";
    context.stroke();

    if (
      hovered ||
      (fidelity === "clusters" && index % 10 === 0) ||
      fidelity === "details"
    ) {
      const label = hovered
        ? `${merchant.label} · ${merchant.transactionCount} transactions`
        : merchant.label;
      context.font = hovered
        ? "600 12px ui-sans-serif, system-ui, sans-serif"
        : "500 10px ui-sans-serif, system-ui, sans-serif";
      const labelX = point.x + merchant.radius + 6;
      const labelY = point.y;
      drawCanvasLabel(
        context,
        label,
        labelX,
        labelY,
        hovered ? "#18181b" : "#52525b",
      );
    }
  });
}

function drawCanvasLabel(
  context: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  color = "#52525b",
) {
  const labelWidth = context.measureText(label).width;
  context.fillStyle = "rgba(255,255,255,0.9)";
  context.fillRect(x - 3, y - 10, labelWidth + 6, 18);
  context.fillStyle = color;
  context.fillText(label, x, y + 3);
}

function drawDotGrid(
  context: CanvasRenderingContext2D,
  canvasSize: { width: number; height: number },
) {
  context.fillStyle = "#e4e4e7";
  for (let x = 11; x < canvasSize.width; x += 22) {
    for (let y = 11; y < canvasSize.height; y += 22) {
      context.fillRect(x, y, 1, 1);
    }
  }
}

function projectCanvasPoint(
  point: { x: number; y: number },
  bounds: DenseLayout["bounds"],
  canvasSize: { width: number; height: number },
  view: CanvasView = initialCanvasView,
  padding = 54,
) {
  const projection = getCanvasProjection(bounds, canvasSize, padding);
  const centerX = canvasSize.width / 2;
  const centerY = canvasSize.height / 2;
  const baseX = point.x * projection.scale + projection.offsetX;
  const baseY = point.y * projection.scale + projection.offsetY;
  return {
    x: (baseX - centerX) * view.zoom + centerX + view.panX,
    y: (baseY - centerY) * view.zoom + centerY + view.panY,
  };
}

function unprojectCanvasPoint(
  point: { x: number; y: number },
  bounds: DenseLayout["bounds"],
  canvasSize: { width: number; height: number },
  view: CanvasView = initialCanvasView,
  padding = 54,
) {
  const projection = getCanvasProjection(bounds, canvasSize, padding);
  const centerX = canvasSize.width / 2;
  const centerY = canvasSize.height / 2;
  const baseX =
    (point.x - centerX - view.panX) / view.zoom + centerX;
  const baseY =
    (point.y - centerY - view.panY) / view.zoom + centerY;
  return {
    x: (baseX - projection.offsetX) / projection.scale,
    y: (baseY - projection.offsetY) / projection.scale,
  };
}

function getCanvasProjection(
  bounds: DenseLayout["bounds"],
  canvasSize: { width: number; height: number },
  padding: number,
) {
  const graphWidth = Math.max(bounds.maxX - bounds.minX, 1);
  const graphHeight = Math.max(bounds.maxY - bounds.minY, 1);
  const scale = Math.min(
    Math.max(canvasSize.width - padding * 2, 1) / graphWidth,
    Math.max(canvasSize.height - padding * 2, 1) / graphHeight,
  );
  const offsetX =
    (canvasSize.width - graphWidth * scale) / 2 - bounds.minX * scale;
  const offsetY =
    (canvasSize.height - graphHeight * scale) / 2 - bounds.minY * scale;
  return { scale, offsetX, offsetY };
}

function getDenseFidelity(zoom: number): DenseFidelity {
  if (zoom < 0.85) return "clusters";
  if (zoom < 1.35) return "relationships";
  if (zoom < 2.4) return "transactions";
  return "details";
}

function getFidelityLabel(fidelity: DenseFidelity) {
  const labels: Record<DenseFidelity, string> = {
    clusters: "Merchant clusters",
    relationships: "User relationships",
    transactions: "Transaction paths",
    details: "Labels & details",
  };
  return labels[fidelity];
}

function buildCanvasLayout(
  transactions: Transaction[],
  participants: PaygraphParticipant[],
  merchants: Merchant[],
): DenseLayout {
  const merchantPoints = new Map<string, DenseMerchantPoint>();
  const userPoints = new Map<string, DensePoint>();
  const merchantTransactionCounts = countBy(
    transactions,
    (transaction) => transaction.merchantId,
  );
  const transactionsByParticipant = new Map<string, Transaction[]>();
  transactions.forEach((transaction) => {
    const connected =
      transactionsByParticipant.get(transaction.cardholderId) ?? [];
    connected.push(transaction);
    transactionsByParticipant.set(transaction.cardholderId, connected);
  });

  const merchantLinkWeights = new Map<string, number>();
  transactionsByParticipant.forEach((participantTransactions) => {
    const merchantIds = [
      ...new Set(
        participantTransactions.map((transaction) => transaction.merchantId),
      ),
    ];
    merchantIds.forEach((merchantId, index) => {
      merchantIds.slice(index + 1).forEach((connectedMerchantId) => {
        const key = [merchantId, connectedMerchantId].sort().join(":");
        merchantLinkWeights.set(key, (merchantLinkWeights.get(key) ?? 0) + 1);
      });
    });
  });

  const relaxedMerchants = createOrganicMerchantLayout(
    merchants,
    merchantLinkWeights,
  );
  merchants.forEach((merchant) => {
    const position = relaxedMerchants.get(merchant.id) ?? { x: 0, y: 0 };
    const transactionCount = merchantTransactionCounts.get(merchant.id) ?? 0;
    merchantPoints.set(merchant.id, {
      id: merchant.id,
      label: merchant.name,
      color: merchantCategoryColors[merchant.category],
      x: position.x,
      y: position.y,
      radius: Math.min(10, 5 + Math.sqrt(transactionCount) * 0.85),
      transactionCount,
    });
  });

  const organicUsers = createOrganicUserLayout(
    participants,
    transactionsByParticipant,
    merchantPoints,
  );
  organicUsers.forEach((user) => {
    userPoints.set(user.id, {
      id: user.id,
      label: user.label,
      x: user.x,
      y: user.y,
      color: "#71717a",
    });
  });

  const pairOccurrences = new Map<string, number>();
  const transactionPoints: DenseTransactionPoint[] = [];
  transactions.forEach((transaction) => {
    const user = userPoints.get(transaction.cardholderId);
    const merchant = merchantPoints.get(transaction.merchantId);
    if (!user || !merchant) return;
    const pairKey = `${transaction.cardholderId}:${transaction.merchantId}`;
    const occurrence = pairOccurrences.get(pairKey) ?? 0;
    pairOccurrences.set(pairKey, occurrence + 1);
    const progress = 0.44 + (occurrence % 3) * 0.08;
    const dx = merchant.x - user.x;
    const dy = merchant.y - user.y;
    const distance = Math.max(Math.hypot(dx, dy), 1);
    const offset = (Math.floor(occurrence / 3) % 3 - 1) * 7;
    transactionPoints.push({
      id: transaction.id,
      label: formatMoney(transaction.amount, transaction.currency),
      x: user.x + dx * progress + (-dy / distance) * offset,
      y: user.y + dy * progress + (dx / distance) * offset,
      userX: user.x,
      userY: user.y,
      merchantX: merchant.x,
      merchantY: merchant.y,
      color: categoryColors[getCategory(transaction.description)],
    });
  });

  const allPoints = [
    ...merchantPoints.values(),
    ...userPoints.values(),
    ...transactionPoints,
  ];
  return {
    merchants: [...merchantPoints.values()],
    users: [...userPoints.values()],
    transactions: transactionPoints,
    bounds: {
      minX: Math.min(...allPoints.map(({ x }) => x)),
      maxX: Math.max(...allPoints.map(({ x }) => x)),
      minY: Math.min(...allPoints.map(({ y }) => y)),
      maxY: Math.max(...allPoints.map(({ y }) => y)),
    },
  };
}

function createOrganicMerchantLayout(
  merchants: Merchant[],
  linkWeights: Map<string, number>,
) {
  const nodes = merchants.map((merchant) => {
    const angle = seededLayoutUnit(`${merchant.id}:angle`) * Math.PI * 2;
    const radius =
      90 + Math.sqrt(seededLayoutUnit(`${merchant.id}:radius`)) * 430;
    return {
      id: merchant.id,
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      velocityX: 0,
      velocityY: 0,
    };
  });
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const nodeIndexById = new Map(nodes.map((node, index) => [node.id, index]));
  const links = [...linkWeights.entries()]
    .map(([key, weight]) => {
      const [sourceId, targetId] = key.split(":");
      const source = nodeById.get(sourceId);
      const target = nodeById.get(targetId);
      const sourceIndex = nodeIndexById.get(sourceId);
      const targetIndex = nodeIndexById.get(targetId);
      return source &&
        target &&
        sourceIndex !== undefined &&
        targetIndex !== undefined
        ? { source, target, sourceIndex, targetIndex, weight }
        : null;
    })
    .filter(
      (
        link,
      ): link is {
        source: (typeof nodes)[number];
        target: (typeof nodes)[number];
        sourceIndex: number;
        targetIndex: number;
        weight: number;
      } => Boolean(link),
    );

  for (let iteration = 0; iteration < 90; iteration += 1) {
    const forces = nodes.map(() => ({ x: 0, y: 0 }));

    for (let leftIndex = 0; leftIndex < nodes.length; leftIndex += 1) {
      for (
        let rightIndex = leftIndex + 1;
        rightIndex < nodes.length;
        rightIndex += 1
      ) {
        const left = nodes[leftIndex];
        const right = nodes[rightIndex];
        const deltaX = right.x - left.x;
        const deltaY = right.y - left.y;
        const distanceSquared = Math.max(
          deltaX * deltaX + deltaY * deltaY,
          36,
        );
        const distance = Math.sqrt(distanceSquared);
        const repulsion = 8000 / distanceSquared;
        const forceX = (deltaX / distance) * repulsion;
        const forceY = (deltaY / distance) * repulsion;
        forces[leftIndex].x -= forceX;
        forces[leftIndex].y -= forceY;
        forces[rightIndex].x += forceX;
        forces[rightIndex].y += forceY;
      }
    }

    links.forEach(({ source, target, sourceIndex, targetIndex, weight }) => {
      const deltaX = target.x - source.x;
      const deltaY = target.y - source.y;
      const distance = Math.max(Math.hypot(deltaX, deltaY), 1);
      const preferredDistance = 115 + 45 / Math.sqrt(weight);
      const strength =
        (distance - preferredDistance) * (0.003 + Math.min(weight, 5) * 0.001);
      const forceX = (deltaX / distance) * strength;
      const forceY = (deltaY / distance) * strength;
      forces[sourceIndex].x += forceX;
      forces[sourceIndex].y += forceY;
      forces[targetIndex].x -= forceX;
      forces[targetIndex].y -= forceY;
    });

    nodes.forEach((node, index) => {
      forces[index].x -= node.x * 0.0018;
      forces[index].y -= node.y * 0.0018;
      node.velocityX = (node.velocityX + forces[index].x) * 0.78;
      node.velocityY = (node.velocityY + forces[index].y) * 0.78;
      const speed = Math.max(Math.hypot(node.velocityX, node.velocityY), 1);
      const speedLimit = 11;
      if (speed > speedLimit) {
        node.velocityX = (node.velocityX / speed) * speedLimit;
        node.velocityY = (node.velocityY / speed) * speedLimit;
      }
      node.x += node.velocityX;
      node.y += node.velocityY;
    });
  }

  return new Map(nodes.map(({ id, x, y }) => [id, { x, y }]));
}

function createOrganicUserLayout(
  participants: PaygraphParticipant[],
  transactionsByParticipant: Map<string, Transaction[]>,
  merchantPoints: Map<string, DenseMerchantPoint>,
) {
  const users = participants.flatMap((participant) => {
    const connectedMerchants = [
      ...new Set(
        (transactionsByParticipant.get(participant.id) ?? []).map(
          (transaction) => transaction.merchantId,
        ),
      ),
    ]
      .map((merchantId) => merchantPoints.get(merchantId))
      .filter(
        (merchant): merchant is DenseMerchantPoint => merchant !== undefined,
      );
    if (!connectedMerchants.length) return [];

    const primary = connectedMerchants[0];
    const centroid = {
      x:
        connectedMerchants.reduce((sum, merchant) => sum + merchant.x, 0) /
        connectedMerchants.length,
      y:
        connectedMerchants.reduce((sum, merchant) => sum + merchant.y, 0) /
        connectedMerchants.length,
    };
    const angle = seededLayoutUnit(`${participant.id}:angle`) * Math.PI * 2;
    const radius =
      24 + Math.sqrt(seededLayoutUnit(`${participant.id}:radius`)) * 64;
    const anchorX = primary.x * 0.64 + centroid.x * 0.36;
    const anchorY = primary.y * 0.64 + centroid.y * 0.36;
    return [
      {
        id: participant.id,
        label: participant.alias,
        x: anchorX + Math.cos(angle) * radius,
        y: anchorY + Math.sin(angle) * radius,
        anchorX,
        anchorY,
      },
    ];
  });

  for (let iteration = 0; iteration < 14; iteration += 1) {
    const forces = users.map(() => ({ x: 0, y: 0 }));
    for (let leftIndex = 0; leftIndex < users.length; leftIndex += 1) {
      for (
        let rightIndex = leftIndex + 1;
        rightIndex < users.length;
        rightIndex += 1
      ) {
        const left = users[leftIndex];
        const right = users[rightIndex];
        const deltaX = right.x - left.x;
        const deltaY = right.y - left.y;
        const distance = Math.max(Math.hypot(deltaX, deltaY), 0.5);
        if (distance >= 20) continue;
        const push = (20 - distance) * 0.2;
        const forceX = (deltaX / distance) * push;
        const forceY = (deltaY / distance) * push;
        forces[leftIndex].x -= forceX;
        forces[leftIndex].y -= forceY;
        forces[rightIndex].x += forceX;
        forces[rightIndex].y += forceY;
      }
    }
    users.forEach((user, index) => {
      user.x += forces[index].x + (user.anchorX - user.x) * 0.025;
      user.y += forces[index].y + (user.anchorY - user.y) * 0.025;
    });
  }

  return users;
}

function seededLayoutUnit(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  hash += 0x6d2b79f5;
  hash = Math.imul(hash ^ (hash >>> 15), hash | 1);
  hash ^= hash + Math.imul(hash ^ (hash >>> 7), hash | 61);
  return ((hash ^ (hash >>> 14)) >>> 0) / 4294967296;
}

function PaygraphNodeView({
  data,
  selected,
}: NodeProps<PaygraphNode>) {
  const isMerchant = data.kind === "merchant";
  const isTransaction = data.kind === "transaction";

  if (data.compact) {
    const compactSize = isMerchant
      ? Math.min(26, 13 + Math.sqrt(data.degree ?? 1) * 1.6)
      : isTransaction
        ? 7
        : 10;

    return (
      <div
        className="group relative"
        style={{ width: compactSize, height: compactSize }}
      >
        <Handle
          type="target"
          position={data.targetPosition ?? Position.Left}
          className="!pointer-events-none !size-0 !border-0 !bg-transparent"
        />
        <Handle
          type="source"
          position={data.sourcePosition ?? Position.Right}
          className="!pointer-events-none !size-0 !border-0 !bg-transparent"
        />
        <span
          className={cn(
            "block size-full rounded-full border border-white shadow-sm transition-transform",
            selected && "scale-150 ring-2 ring-zinc-900/30 ring-offset-1",
          )}
          style={{ backgroundColor: data.color }}
        />
        <span
          className={cn(
            "pointer-events-none absolute left-[calc(100%+5px)] top-1/2 z-10 -translate-y-1/2 whitespace-nowrap rounded bg-white/90 px-1 py-0.5 text-[9px] font-medium text-zinc-700 shadow-sm backdrop-blur transition-opacity",
            selected || data.showLabel
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100",
          )}
        >
          {data.label}
        </span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "group relative transition-[filter,transform] duration-150",
        selected && "scale-[1.03]",
      )}
      style={{
        width: isMerchant ? 164 : isTransaction ? 142 : 170,
        filter: selected
          ? `drop-shadow(0 5px 12px ${data.color}40)`
          : "drop-shadow(0 4px 10px rgb(24 24 27 / 0.12))",
      }}
    >
      <Handle
        type="target"
        position={data.targetPosition ?? Position.Left}
        className="!pointer-events-none !size-1 !border-0 !bg-transparent"
      />
      <Handle
        type="source"
        position={data.sourcePosition ?? Position.Right}
        className="!pointer-events-none !size-1 !border-0 !bg-transparent"
      />
      <div
        className={cn(
          "overflow-hidden border bg-white/95 backdrop-blur",
          isMerchant
            ? "rounded-lg border-zinc-300"
            : isTransaction
              ? "rounded-xl border-zinc-200"
              : "rounded-full border-zinc-200",
          selected && "ring-2 ring-zinc-900/70 ring-offset-2 ring-offset-zinc-50",
        )}
      >
        <div
          className={cn(
            "flex items-center",
            isMerchant
              ? "gap-2.5 px-3 py-2.5"
              : isTransaction
                ? "gap-2.5 px-3 py-2.5"
                : "gap-2.5 px-3 py-2",
          )}
        >
          <span
            className={cn(
              "grid shrink-0 place-items-center rounded-full",
              isMerchant
                ? "size-8"
                : isTransaction
                  ? "size-8"
                  : "size-7",
            )}
            style={{
              color: data.color,
              backgroundColor: `${data.color}1f`,
              boxShadow: `inset 0 0 0 1px ${data.color}35`,
            }}
          >
            {isMerchant ? (
              <Store className="size-3.5" />
            ) : isTransaction ? (
              data.category === "Earn" || data.category === "Adjustment" ? (
                <ArrowDownLeft className="size-3.5" />
              ) : (
                <ArrowUpRight className="size-3.5" />
              )
            ) : (
              <UserRound className="size-3.5" />
            )}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-xs font-semibold text-zinc-950">
              {data.label}
            </span>
            <span className="mt-0.5 block truncate text-[10px] text-zinc-500">
              {data.caption}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}

function NodeInspector({
  node,
  onClose,
}: {
  node: PaygraphNode;
  onClose: () => void;
}) {
  const { data } = node;
  return (
    <aside className="absolute bottom-4 right-4 z-10 w-[calc(100%-2rem)] max-w-[330px] overflow-hidden rounded-xl border border-zinc-200 bg-white/95 text-zinc-950 shadow-xl backdrop-blur-xl">
      <div className="flex items-start gap-3 border-b border-zinc-200 p-4">
        <span
          className="grid size-9 shrink-0 place-items-center rounded-lg"
          style={{
            color: data.color,
            backgroundColor: `${data.color}20`,
          }}
        >
          {data.kind === "merchant" ? (
            <Store className="size-4" />
          ) : data.kind === "transaction" ? (
            <CreditCard className="size-4" />
          ) : (
            <UserRound className="size-4" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
            {data.kind}
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold">{data.label}</p>
          <p className="mt-0.5 truncate text-xs text-zinc-500">{data.caption}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="-mr-1 -mt-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-950"
          onClick={onClose}
          aria-label="Close node details"
        >
          <X className="size-4" />
        </Button>
      </div>
      <dl className="grid grid-cols-2 gap-px bg-zinc-200">
        {data.details.map((detail) => (
          <div className="min-w-0 bg-white p-3" key={detail.label}>
            <dt className="text-[10px] uppercase tracking-wider text-zinc-500">
              {detail.label}
            </dt>
            <dd className="mt-1 truncate text-xs font-medium text-zinc-800">
              {detail.value}
            </dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

function buildGraph(
  transactions: Transaction[],
  participants: PaygraphParticipant[],
  merchants: Merchant[],
) {
  if (merchants.length === 1) {
    return buildMerchantRadialGraph(transactions, participants, merchants[0]);
  }
  return transactions.length > 120
    ? buildDenseGraph(transactions, participants, merchants)
    : buildLayeredGraph(transactions, participants, merchants);
}

function buildDenseGraph(
  transactions: Transaction[],
  participants: PaygraphParticipant[],
  merchants: Merchant[],
): { nodes: PaygraphNode[]; edges: Edge[] } {
  const nodes: PaygraphNode[] = [];
  const edges: Edge[] = [];
  const merchantPositions = new Map<string, { x: number; y: number }>();
  const participantPositions = new Map<string, { x: number; y: number }>();
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  merchants.forEach((merchant, index) => {
    const angle = index * goldenAngle;
    const radius = 90 + Math.sqrt(index) * 84;
    const position = {
      x: Math.cos(angle) * radius * 1.28,
      y: Math.sin(angle) * radius,
    };
    const merchantTransactions = transactions.filter(
      (transaction) => transaction.merchantId === merchant.id,
    );
    merchantPositions.set(merchant.id, position);
    nodes.push({
      id: `merchant-${merchant.id}`,
      type: "paygraph",
      position,
      origin: [0.5, 0.5],
      zIndex: 3,
      data: {
        kind: "merchant",
        label: merchant.name,
        caption: `${capitalize(merchant.category)} · ${merchant.location}`,
        color: merchantCategoryColors[merchant.category],
        compact: true,
        degree: merchantTransactions.length,
        showLabel: index % 9 === 0,
        details: [
          { label: "Category", value: capitalize(merchant.category) },
          { label: "Location", value: merchant.location },
          { label: "Transactions", value: String(merchantTransactions.length) },
          {
            label: "Volume",
            value: formatMoney(
              merchantTransactions.reduce((sum, item) => sum + item.amount, 0),
              merchantTransactions[0]?.currency ?? "USD",
            ),
          },
        ],
      },
      ariaLabel: `${merchant.name}, merchant`,
    });
  });

  const participantsByPrimaryMerchant = new Map<
    string,
    PaygraphParticipant[]
  >();
  participants.forEach((participant) => {
    const primaryMerchantId =
      transactions.find(
        (transaction) => transaction.cardholderId === participant.id,
      )?.merchantId ?? merchants[0]?.id;
    if (!primaryMerchantId) return;
    const grouped = participantsByPrimaryMerchant.get(primaryMerchantId) ?? [];
    grouped.push(participant);
    participantsByPrimaryMerchant.set(primaryMerchantId, grouped);
  });

  let participantIndex = 0;
  participantsByPrimaryMerchant.forEach(
    (groupedParticipants, merchantId) => {
      const merchantPosition = merchantPositions.get(merchantId) ?? {
        x: 0,
        y: 0,
      };

      groupedParticipants.forEach((participant, localIndex) => {
        const angle =
          (localIndex * Math.PI * 2) /
            Math.max(groupedParticipants.length, 1) +
          (merchantId.length % 7) * 0.24;
        const ring = Math.floor(localIndex / 8);
        const radius = 62 + ring * 38;
        const position = {
          x: merchantPosition.x + Math.cos(angle) * radius,
          y: merchantPosition.y + Math.sin(angle) * radius,
        };
        const participantTransactions = transactions.filter(
          (transaction) => transaction.cardholderId === participant.id,
        );
        participantPositions.set(participant.id, position);
        nodes.push({
          id: `user-${participant.id}`,
          type: "paygraph",
          position,
          origin: [0.5, 0.5],
          zIndex: 2,
          data: {
            kind: "user",
            label: participant.alias,
            caption: `${participantTransactions.length} transactions`,
            color: "#52525b",
            compact: true,
            degree: participantTransactions.length,
            showLabel: participantIndex % 47 === 0,
            details: [
              { label: "Status", value: capitalize(participant.status) },
              {
                label: "Transactions",
                value: String(participantTransactions.length),
              },
              { label: "User reference", value: participant.alias },
              {
                label: "Total value",
                value: formatMoney(
                  participantTransactions.reduce(
                    (sum, item) => sum + item.amount,
                    0,
                  ),
                  participantTransactions[0]?.currency ?? "USD",
                ),
              },
            ],
          },
          ariaLabel: `${participant.alias}, anonymized user`,
        });
        participantIndex += 1;
      });
    },
  );

  const pairOccurrences = new Map<string, number>();
  transactions.forEach((transaction, index) => {
    const userPosition = participantPositions.get(transaction.cardholderId);
    const merchantPosition = merchantPositions.get(transaction.merchantId);
    if (!userPosition || !merchantPosition) return;

    const pairKey = `${transaction.cardholderId}:${transaction.merchantId}`;
    const occurrence = pairOccurrences.get(pairKey) ?? 0;
    pairOccurrences.set(pairKey, occurrence + 1);
    const progress = 0.42 + ((occurrence % 3) - 1) * 0.12;
    const dx = merchantPosition.x - userPosition.x;
    const dy = merchantPosition.y - userPosition.y;
    const distance = Math.max(Math.hypot(dx, dy), 1);
    const offset = (Math.floor(occurrence / 3) % 3 - 1) * 15;
    const position = {
      x: userPosition.x + dx * progress + (-dy / distance) * offset,
      y: userPosition.y + dy * progress + (dx / distance) * offset,
    };
    const category = getCategory(transaction.description);
    const color = categoryColors[category];
    const participant = participants.find(
      ({ id }) => id === transaction.cardholderId,
    );
    const merchant = merchants.find(({ id }) => id === transaction.merchantId);

    nodes.push({
      id: `transaction-${transaction.id}`,
      type: "paygraph",
      position,
      origin: [0.5, 0.5],
      zIndex: 1,
      data: {
        kind: "transaction",
        label: formatMoney(transaction.amount, transaction.currency),
        caption: transaction.description,
        color,
        category,
        amount: transaction.amount,
        currency: transaction.currency,
        compact: true,
        details: [
          { label: "Type", value: category },
          { label: "Date", value: formatDate(transaction.createdAt) },
          { label: "Reference", value: transaction.id.toUpperCase() },
          {
            label: "Amount",
            value: formatMoney(transaction.amount, transaction.currency),
          },
          { label: "User", value: participant?.alias ?? "Unknown user" },
          { label: "Merchant", value: merchant?.name ?? "Unassigned" },
        ],
      },
      ariaLabel: `${category} transaction for ${formatMoney(transaction.amount, transaction.currency)}`,
    });

    edges.push(
      {
        id: `user-${transaction.id}`,
        source: `user-${transaction.cardholderId}`,
        target: `transaction-${transaction.id}`,
        type: "straight",
        selectable: false,
        style: { stroke: color, strokeWidth: 0.75, opacity: 0.24 },
      },
      {
        id: `merchant-${transaction.id}`,
        source: `transaction-${transaction.id}`,
        target: `merchant-${transaction.merchantId}`,
        type: "straight",
        selectable: false,
        style: { stroke: color, strokeWidth: 0.9, opacity: 0.3 },
      },
    );

    if (index % 100 === 0) {
      nodes[nodes.length - 1].data.showLabel = true;
    }
  });

  return { nodes, edges };
}

function buildMerchantRadialGraph(
  transactions: Transaction[],
  participants: PaygraphParticipant[],
  merchant: Merchant,
): { nodes: PaygraphNode[]; edges: Edge[] } {
  const nodes: PaygraphNode[] = [];
  const edges: Edge[] = [];
  const merchantId = `merchant-${merchant.id}`;
  const merchantColor = merchantCategoryColors[merchant.category];
  const participantById = new Map(
    participants.map((participant) => [participant.id, participant]),
  );
  const transactionsByParticipant = new Map<string, Transaction[]>();
  transactions.forEach((transaction) => {
    const participantTransactions =
      transactionsByParticipant.get(transaction.cardholderId) ?? [];
    participantTransactions.push(transaction);
    transactionsByParticipant.set(
      transaction.cardholderId,
      participantTransactions,
    );
  });

  const radialParticipants = participants
    .filter((participant) => transactionsByParticipant.has(participant.id))
    .sort(
      (left, right) =>
        seededLayoutUnit(`${merchant.id}:${left.id}:order`) -
        seededLayoutUnit(`${merchant.id}:${right.id}:order`),
    );
  const ringCapacity = 12;
  const innerCount =
    radialParticipants.length > ringCapacity
      ? Math.ceil(radialParticipants.length * 0.46)
      : radialParticipants.length;
  const ringCounts =
    radialParticipants.length > ringCapacity
      ? [innerCount, radialParticipants.length - innerCount]
      : [radialParticipants.length];
  const participantPositions = new Map<
    string,
    { x: number; y: number; angle: number }
  >();
  let participantOffset = 0;

  ringCounts.forEach((ringCount, ringIndex) => {
    const radiusX = ringIndex === 0 ? 500 : 720;
    const radiusY = ringIndex === 0 ? 275 : 405;
    const startAngle =
      seededLayoutUnit(`${merchant.id}:ring:${ringIndex}`) * Math.PI * 2;
    const slot = (Math.PI * 2) / Math.max(ringCount, 1);

    radialParticipants
      .slice(participantOffset, participantOffset + ringCount)
      .forEach((participant, localIndex) => {
        const jitter =
          (seededLayoutUnit(`${participant.id}:radial-jitter`) - 0.5) *
          slot *
          0.34;
        const angle = startAngle + localIndex * slot + jitter;
        const radiusJitter =
          (seededLayoutUnit(`${participant.id}:radius-jitter`) - 0.5) * 42;
        const position = {
          x: Math.cos(angle) * (radiusX + radiusJitter),
          y: Math.sin(angle) * (radiusY + radiusJitter * 0.55),
          angle,
        };
        participantPositions.set(participant.id, position);
      });
    participantOffset += ringCount;
  });

  radialParticipants.forEach((participant) => {
    const participantTransactions =
      transactionsByParticipant.get(participant.id) ?? [];
    const position = participantPositions.get(participant.id);
    if (!position) return;
    const sourcePosition = inwardHandlePosition(position.angle);

    nodes.push({
      id: `user-${participant.id}`,
      type: "paygraph",
      position,
      origin: [0.5, 0.5],
      zIndex: 2,
      data: {
        kind: "user",
        label: participant.alias,
        caption: `${participantTransactions.length} connected transaction${participantTransactions.length === 1 ? "" : "s"}`,
        color: "#52525b",
        sourcePosition,
        details: [
          { label: "Status", value: capitalize(participant.status) },
          {
            label: "Transactions",
            value: String(participantTransactions.length),
          },
          { label: "User reference", value: participant.alias },
          {
            label: "Total value",
            value: formatMoney(
              participantTransactions.reduce(
                (sum, transaction) => sum + transaction.amount,
                0,
              ),
              participantTransactions[0]?.currency ?? "USD",
            ),
          },
        ],
      },
      ariaLabel: `${participant.alias}, anonymized user`,
    });

    participantTransactions.forEach((transaction, transactionIndex) => {
      const category = getCategory(transaction.description);
      const color = categoryColors[category];
      const tangentX = -Math.sin(position.angle);
      const tangentY = Math.cos(position.angle);
      const spread =
        (transactionIndex - (participantTransactions.length - 1) / 2) * 118;
      const transactionPosition = {
        x: position.x * 0.56 + tangentX * spread,
        y: position.y * 0.56 + tangentY * spread * 0.64,
      };
      const targetPosition = outwardHandlePosition(position.angle);
      const sourcePosition = inwardHandlePosition(position.angle);

      nodes.push({
        id: `transaction-${transaction.id}`,
        type: "paygraph",
        position: transactionPosition,
        origin: [0.5, 0.5],
        zIndex: 2,
        data: {
          kind: "transaction",
          label: formatMoney(transaction.amount, transaction.currency),
          caption: transaction.description,
          color,
          category,
          amount: transaction.amount,
          currency: transaction.currency,
          targetPosition,
          sourcePosition,
          details: [
            { label: "Type", value: category },
            { label: "Date", value: formatDate(transaction.createdAt) },
            { label: "Reference", value: transaction.id.toUpperCase() },
            {
              label: "Amount",
              value: formatMoney(transaction.amount, transaction.currency),
            },
            {
              label: "User",
              value:
                participantById.get(transaction.cardholderId)?.alias ??
                "Unknown user",
            },
            { label: "Merchant", value: merchant.name },
          ],
        },
        ariaLabel: `${category} transaction for ${formatMoney(transaction.amount, transaction.currency)}`,
      });

      edges.push(
        {
          id: `user-${transaction.id}`,
          source: `user-${transaction.cardholderId}`,
          target: `transaction-${transaction.id}`,
          type: "straight",
          selectable: false,
          style: {
            stroke: color,
            strokeWidth: 1.15,
            opacity: 0.5,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color,
            width: 10,
            height: 10,
          },
        },
        {
          id: `merchant-${transaction.id}`,
          source: `transaction-${transaction.id}`,
          target: merchantId,
          type: "straight",
          animated: true,
          selectable: false,
          style: {
            stroke: color,
            strokeWidth: 1.4,
            opacity: 0.66,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color,
            width: 11,
            height: 11,
          },
        },
      );
    });
  });

  nodes.push({
    id: merchantId,
    type: "paygraph",
    position: { x: 0, y: 0 },
    origin: [0.5, 0.5],
    zIndex: 4,
    data: {
      kind: "merchant",
      label: merchant.name,
      caption: `${capitalize(merchant.category)} · ${merchant.location}`,
      color: merchantColor,
      details: [
        { label: "Category", value: capitalize(merchant.category) },
        { label: "Location", value: merchant.location },
        { label: "Transactions", value: String(transactions.length) },
        {
          label: "Volume",
          value: formatMoney(
            transactions.reduce(
              (sum, transaction) => sum + transaction.amount,
              0,
            ),
            transactions[0]?.currency ?? "USD",
          ),
        },
      ],
    },
    ariaLabel: `${merchant.name}, merchant`,
  });

  return { nodes, edges };
}

function inwardHandlePosition(angle: number) {
  const x = Math.cos(angle);
  const y = Math.sin(angle);
  if (Math.abs(x) >= Math.abs(y)) {
    return x >= 0 ? Position.Left : Position.Right;
  }
  return y >= 0 ? Position.Top : Position.Bottom;
}

function outwardHandlePosition(angle: number) {
  const inward = inwardHandlePosition(angle);
  const opposites: Record<Position, Position> = {
    [Position.Left]: Position.Right,
    [Position.Right]: Position.Left,
    [Position.Top]: Position.Bottom,
    [Position.Bottom]: Position.Top,
  };
  return opposites[inward];
}

function buildLayeredGraph(
  transactions: Transaction[],
  participants: PaygraphParticipant[],
  merchants: Merchant[],
): { nodes: PaygraphNode[]; edges: Edge[] } {
  const orderedTransactions = [...transactions].sort((left, right) => {
    const participantOrder =
      participants.findIndex(({ id }) => id === left.cardholderId) -
      participants.findIndex(({ id }) => id === right.cardholderId);
    return participantOrder || left.createdAt.localeCompare(right.createdAt);
  });
  const transactionColumns = orderedTransactions.length > 8 ? 2 : 1;
  const transactionRows = Math.ceil(
    orderedTransactions.length / transactionColumns,
  );
  const verticalSpan = Math.max(420, (transactionRows - 1) * 96);
  const transactionPositions = new Map<string, { x: number; y: number }>();
  const nodes: PaygraphNode[] = [];
  const edges: Edge[] = [];

  orderedTransactions.forEach((transaction, index) => {
    const column = index % transactionColumns;
    const row = Math.floor(index / transactionColumns);
    const position = {
      x:
        transactionColumns === 1
          ? 0
          : column === 0
            ? -92
            : 92,
      y: distributedY(row, transactionRows, verticalSpan),
    };
    transactionPositions.set(transaction.id, position);
    const category = getCategory(transaction.description);
    const color = categoryColors[category];
    const merchant = merchants.find(({ id }) => id === transaction.merchantId);
    const participant = participants.find(
      ({ id }) => id === transaction.cardholderId,
    );

    nodes.push({
      id: `transaction-${transaction.id}`,
      type: "paygraph",
      position,
      origin: [0.5, 0.5],
      zIndex: 2,
      data: {
        kind: "transaction",
        label: formatMoney(transaction.amount, transaction.currency),
        caption: transaction.description,
        color,
        category,
        amount: transaction.amount,
        currency: transaction.currency,
        details: [
          { label: "Type", value: category },
          { label: "Date", value: formatDate(transaction.createdAt) },
          { label: "Reference", value: transaction.id.toUpperCase() },
          { label: "Amount", value: formatMoney(transaction.amount, transaction.currency) },
          { label: "User", value: participant?.alias ?? "Unknown user" },
          { label: "Merchant", value: merchant?.name ?? "Unassigned" },
        ],
      },
      ariaLabel: `${category} transaction for ${formatMoney(transaction.amount, transaction.currency)}`,
    });
  });

  const orderedParticipants = [...participants].sort(
    (left, right) =>
      averageConnectedY(left.id, "user", transactions, transactionPositions) -
      averageConnectedY(right.id, "user", transactions, transactionPositions),
  );
  orderedParticipants.forEach((participant, index) => {
    const participantTransactions = transactions.filter(
      (transaction) => transaction.cardholderId === participant.id,
    );
    const participantId = `user-${participant.id}`;

    nodes.push({
      id: participantId,
      type: "paygraph",
      position: {
        x: -510,
        y: distributedY(index, orderedParticipants.length, verticalSpan),
      },
      origin: [0.5, 0.5],
      data: {
        kind: "user",
        label: participant.alias,
        caption: `${participantTransactions.length} connected transaction${participantTransactions.length === 1 ? "" : "s"}`,
        color: "#52525b",
        details: [
          { label: "Status", value: capitalize(participant.status) },
          { label: "Transactions", value: String(participantTransactions.length) },
          { label: "User reference", value: participant.alias },
          {
            label: "Total value",
            value: formatMoney(
              participantTransactions.reduce((sum, item) => sum + item.amount, 0),
              participantTransactions[0]?.currency ?? "USD",
            ),
          },
        ],
      },
      ariaLabel: `${participant.alias}, anonymized user`,
    });

    participantTransactions.forEach((transaction) => {
      const transactionColor = categoryColors[getCategory(transaction.description)];
      edges.push({
        id: `user-${transaction.id}`,
        source: participantId,
        target: `transaction-${transaction.id}`,
        type: "straight",
        selectable: false,
        style: {
          stroke: transactionColor,
          strokeWidth: 1.25,
          opacity: 0.52,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: transactionColor,
          width: 10,
          height: 10,
        },
      });
    });
  });

  const orderedMerchants = [...merchants].sort(
    (left, right) =>
      averageConnectedY(left.id, "merchant", transactions, transactionPositions) -
      averageConnectedY(right.id, "merchant", transactions, transactionPositions),
  );
  orderedMerchants.forEach((merchant, index) => {
    const merchantTransactions = transactions.filter(
      (transaction) => transaction.merchantId === merchant.id,
    );
    const merchantId = `merchant-${merchant.id}`;
    const color = merchantCategoryColors[merchant.category];

    nodes.push({
      id: merchantId,
      type: "paygraph",
      position: {
        x: 510,
        y: distributedY(index, orderedMerchants.length, verticalSpan),
      },
      origin: [0.5, 0.5],
      data: {
        kind: "merchant",
        label: merchant.name,
        caption: `${capitalize(merchant.category)} · ${merchant.location}`,
        color,
        details: [
          { label: "Category", value: capitalize(merchant.category) },
          { label: "Location", value: merchant.location },
          { label: "Transactions", value: String(merchantTransactions.length) },
          {
            label: "Volume",
            value: formatMoney(
              merchantTransactions.reduce((sum, item) => sum + item.amount, 0),
              merchantTransactions[0]?.currency ?? "USD",
            ),
          },
        ],
      },
      ariaLabel: `${merchant.name}, merchant`,
    });

    merchantTransactions.forEach((transaction) => {
      const transactionColor = categoryColors[getCategory(transaction.description)];
      edges.push({
        id: `merchant-${transaction.id}`,
        source: `transaction-${transaction.id}`,
        target: merchantId,
        type: "straight",
        animated: true,
        selectable: false,
        style: {
          stroke: transactionColor,
          strokeWidth: 1.5,
          opacity: 0.68,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: transactionColor,
          width: 12,
          height: 12,
        },
      });
    });
  });

  return { nodes, edges };
}

function Metric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  const icons = {
    "Transaction volume": CircleDollarSign,
    "Anonymized users": UserRound,
    "Connected merchants": Store,
    "Average transaction": CalendarDays,
  };
  const Icon = icons[label as keyof typeof icons] ?? Network;
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm shadow-zinc-200/50">
      <div className="flex items-center justify-between">
        <p className="text-sm text-zinc-500">{label}</p>
        <Icon className="size-4 text-zinc-400" />
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-zinc-500">{detail}</p>
    </div>
  );
}

function PartnerIntelligence({
  distributor,
  insights,
}: {
  distributor: Distributor;
  insights: PartnerInsights;
}) {
  const leadOverlap = insights.merchantOverlaps[0];
  const crossMerchantHeadline =
    insights.multiMerchantRate >= 65
      ? "Cross-merchant behavior is the norm"
      : insights.multiMerchantRate >= 35
        ? "Cross-merchant behavior is gaining traction"
        : "Cross-merchant growth is underdeveloped";
  const opportunityCopy = leadOverlap
    ? `Pilot an “earn at ${leadOverlap.first.name}, unlock at ${leadOverlap.second.name}” offer with the ${leadOverlap.sharedCardholders} cardholders already connecting both merchants.`
    : `Introduce a second-merchant reward to the most active ${distributor.name} cardholders and measure whether it expands their network usage.`;
  const signals = [
    {
      icon: BadgeDollarSign,
      label: "Reward engagement",
      value: `${insights.rewardReturnRate}%`,
      description: `${insights.rewardReturnCount} cardholders returned after reward or redemption activity.`,
      action: "Trigger a next-best offer while intent is still high.",
      color: "#7c3aed",
    },
    {
      icon: TrendingUp,
      label: "High-value cohort",
      value: `${insights.highValueSpendShare}%`,
      description: "of volume comes from the highest-spending 20% of cardholders.",
      action: "Protect this cohort with status benefits and early access.",
      color: "#0f766e",
    },
    {
      icon: CalendarDays,
      label: "Spending rhythm",
      value: insights.topSpendDay,
      description: `${insights.topSpendDayShare}% of network volume lands on this day.`,
      action: "Time merchant-funded offers just ahead of the peak.",
      color: "#2563eb",
    },
    {
      icon: GitBranch,
      label: "Category bridge",
      value: insights.categoryBridge?.label ?? "Emerging",
      description: insights.categoryBridge
        ? `${insights.categoryBridge.cardholderCount} cardholders connect these categories.`
        : "More activity will reveal the strongest category affinity.",
      action: "Package complementary merchants into one member journey.",
      color: "#c2410c",
    },
  ];

  return (
    <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm shadow-zinc-200/70">
      <div className="flex flex-col gap-3 border-b border-zinc-200 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="grid size-8 place-items-center rounded-lg"
              style={{
                color: distributor.brand.primary,
                backgroundColor: `${distributor.brand.primary}14`,
              }}
            >
              <Sparkles className="size-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-zinc-950">
                Partner intelligence
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">
                Opportunity signals inferred from the visible commerce graph
              </p>
            </div>
          </div>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-800">
          <Lightbulb className="size-3" />
          Illustrative findings
        </span>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.7fr)]">
        <div className="border-b border-zinc-200 p-5 lg:border-b-0 lg:border-r">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
            Lead opportunity
          </p>
          <div className="mt-3 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-xl">
              <p className="text-xl font-semibold tracking-tight text-zinc-950 sm:text-2xl">
                {crossMerchantHeadline}
              </p>
              <p className="mt-2 text-sm leading-6 text-zinc-600">
                <span className="font-semibold text-zinc-950">
                  {insights.multiMerchantCount} of {insights.cardholderCount}
                </span>{" "}
                cardholders transact with more than one merchant, averaging{" "}
                <span className="font-semibold text-zinc-950">
                  {insights.averageMerchantRelationships.toFixed(1)} merchant
                  relationships
                </span>{" "}
                each.
              </p>
            </div>
            <div className="shrink-0 sm:text-right">
              <p
                className="text-4xl font-semibold tabular-nums tracking-tight"
                style={{ color: distributor.brand.primary }}
              >
                {insights.multiMerchantRate}%
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                multi-merchant reach
              </p>
            </div>
          </div>

          <div
            className="mt-5 rounded-lg border p-4"
            style={{
              borderColor: `${distributor.brand.primary}30`,
              backgroundColor: `${distributor.brand.primary}08`,
            }}
          >
            <div className="flex items-start gap-3">
              <span
                className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full text-white"
                style={{ backgroundColor: distributor.brand.primary }}
              >
                <Target className="size-3.5" />
              </span>
              <div>
                <p className="text-xs font-semibold text-zinc-950">
                  Recommended next move
                </p>
                <p className="mt-1 text-xs leading-5 text-zinc-600">
                  {opportunityCopy}
                </p>
              </div>
              <ArrowRight className="ml-auto mt-1 size-4 shrink-0 text-zinc-400" />
            </div>
          </div>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-zinc-950">
                Best cross-promotion pairs
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">
                Ranked by shared cardholder audience
              </p>
            </div>
            <UsersRound className="size-4 text-zinc-400" />
          </div>
          <div className="mt-4 space-y-4">
            {insights.merchantOverlaps.length ? (
              insights.merchantOverlaps.map((overlap, index) => (
                <div key={`${overlap.first.id}-${overlap.second.id}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-zinc-800">
                        {overlap.first.name}
                        <span className="mx-1.5 text-zinc-300">+</span>
                        {overlap.second.name}
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-500">
                        {overlap.overlapRate}% of the smaller audience overlaps
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-zinc-950">
                      {overlap.sharedCardholders} shared
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(overlap.overlapRate, 4)}%`,
                        backgroundColor:
                          index === 0
                            ? distributor.brand.primary
                            : `${distributor.brand.primary}${index === 1 ? "a8" : "70"}`,
                      }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-lg border border-dashed border-zinc-200 p-4 text-center text-xs leading-5 text-zinc-500">
                A larger transaction sample will reveal merchant-to-merchant
                audience overlaps.
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid border-t border-zinc-200 sm:grid-cols-2 xl:grid-cols-4">
        {signals.map((signal, index) => {
          const Icon = signal.icon;
          return (
            <div
              className={cn(
                "p-4",
                index % 2 === 0 && "sm:border-r",
                index < 2 && "border-b xl:border-b-0",
                index > 0 && "xl:border-l",
              )}
              key={signal.label}
            >
              <div className="flex items-center gap-2">
                <span
                  className="grid size-7 place-items-center rounded-md"
                  style={{
                    color: signal.color,
                    backgroundColor: `${signal.color}12`,
                  }}
                >
                  <Icon className="size-3.5" />
                </span>
                <p className="text-xs font-medium text-zinc-500">
                  {signal.label}
                </p>
              </div>
              <p className="mt-3 truncate text-lg font-semibold text-zinc-950">
                {signal.value}
              </p>
              <p className="mt-1 min-h-10 text-xs leading-5 text-zinc-500">
                {signal.description}
              </p>
              <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-4 text-zinc-700">
                <Activity className="mt-0.5 size-3 shrink-0 text-zinc-400" />
                {signal.action}
              </p>
            </div>
          );
        })}
      </div>

      <div className="flex items-start gap-2 border-t border-zinc-200 bg-zinc-50 px-5 py-3 text-[11px] leading-4 text-zinc-500">
        <Lightbulb className="mt-0.5 size-3 shrink-0" />
        These mock signals demonstrate what Paygraph could surface from
        anonymized transaction relationships. Validate audience sizes,
        causality, and consent rules before activating a campaign.
      </div>
    </section>
  );
}

function GraphState({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="grid min-h-[620px] place-items-center bg-zinc-50 px-6 text-center">
      <div>
        <span className="mx-auto grid size-12 place-items-center rounded-full border border-zinc-200 bg-white shadow-sm">
          <Icon className="size-5 text-zinc-500" />
        </span>
        <p className="mt-4 font-medium text-zinc-950">{title}</p>
        <p className="mt-1 max-w-sm text-sm leading-6 text-zinc-500">
          {description}
        </p>
      </div>
    </div>
  );
}

function countBy<T>(items: T[], getKey: (item: T) => string) {
  const counts = new Map<string, number>();
  items.forEach((item) => {
    const key = getKey(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  return counts;
}

function buildPartnerInsights(
  transactions: Transaction[],
  merchants: Merchant[],
): PartnerInsights {
  const merchantById = new Map(merchants.map((merchant) => [merchant.id, merchant]));
  const transactionsByCardholder = new Map<string, Transaction[]>();
  const merchantReach = new Map<string, number>();

  transactions.forEach((transaction) => {
    const grouped = transactionsByCardholder.get(transaction.cardholderId) ?? [];
    grouped.push(transaction);
    transactionsByCardholder.set(transaction.cardholderId, grouped);
  });

  const overlapCounts = new Map<string, number>();
  const categoryBridgeCounts = new Map<string, number>();
  let multiMerchantCount = 0;
  let merchantRelationshipCount = 0;

  transactionsByCardholder.forEach((cardholderTransactions) => {
    const merchantIds = [
      ...new Set(
        cardholderTransactions
          .map((transaction) => transaction.merchantId)
          .filter((merchantId) => merchantById.has(merchantId)),
      ),
    ].sort();
    merchantRelationshipCount += merchantIds.length;
    if (merchantIds.length > 1) multiMerchantCount += 1;

    merchantIds.forEach((merchantId) => {
      merchantReach.set(merchantId, (merchantReach.get(merchantId) ?? 0) + 1);
    });
    for (let firstIndex = 0; firstIndex < merchantIds.length; firstIndex += 1) {
      for (
        let secondIndex = firstIndex + 1;
        secondIndex < merchantIds.length;
        secondIndex += 1
      ) {
        const key = `${merchantIds[firstIndex]}::${merchantIds[secondIndex]}`;
        overlapCounts.set(key, (overlapCounts.get(key) ?? 0) + 1);
      }
    }

    const categories = [
      ...new Set(
        merchantIds
          .map((merchantId) => merchantById.get(merchantId)?.category)
          .filter((category): category is Merchant["category"] =>
            Boolean(category),
          ),
      ),
    ].sort();
    for (let firstIndex = 0; firstIndex < categories.length; firstIndex += 1) {
      for (
        let secondIndex = firstIndex + 1;
        secondIndex < categories.length;
        secondIndex += 1
      ) {
        const key = `${categories[firstIndex]}::${categories[secondIndex]}`;
        categoryBridgeCounts.set(
          key,
          (categoryBridgeCounts.get(key) ?? 0) + 1,
        );
      }
    }
  });

  const merchantOverlaps = [...overlapCounts.entries()]
    .map(([key, sharedCardholders]) => {
      const [firstId, secondId] = key.split("::");
      const first = merchantById.get(firstId);
      const second = merchantById.get(secondId);
      if (!first || !second) return null;
      const smallerAudience = Math.min(
        merchantReach.get(firstId) ?? 0,
        merchantReach.get(secondId) ?? 0,
      );
      return {
        first,
        second,
        sharedCardholders,
        overlapRate: Math.round(
          (sharedCardholders / Math.max(smallerAudience, 1)) * 100,
        ),
      };
    })
    .filter((overlap): overlap is MerchantOverlap => overlap !== null)
    .sort(
      (left, right) =>
        right.sharedCardholders - left.sharedCardholders ||
        right.overlapRate - left.overlapRate,
    )
    .slice(0, 3);

  let rewardCardholders = 0;
  let rewardReturnCount = 0;
  transactionsByCardholder.forEach((cardholderTransactions) => {
    const ordered = [...cardholderTransactions].sort((left, right) =>
      left.createdAt.localeCompare(right.createdAt),
    );
    const rewardIndexes = ordered
      .map((transaction, index) =>
        ["Earn", "Redemption"].includes(getCategory(transaction.description))
          ? index
          : -1,
      )
      .filter((index) => index >= 0);
    if (!rewardIndexes.length) return;
    rewardCardholders += 1;
    const returned = rewardIndexes.some((rewardIndex) => {
      const rewardDate = new Date(`${ordered[rewardIndex].createdAt}T00:00:00Z`);
      return ordered.slice(rewardIndex + 1).some((transaction) => {
        const nextDate = new Date(`${transaction.createdAt}T00:00:00Z`);
        const daysLater =
          (nextDate.getTime() - rewardDate.getTime()) / (1000 * 60 * 60 * 24);
        return daysLater >= 0 && daysLater <= 14;
      });
    });
    if (returned) rewardReturnCount += 1;
  });

  const spendByCardholder = [...transactionsByCardholder.values()]
    .map((cardholderTransactions) =>
      cardholderTransactions.reduce(
        (sum, transaction) => sum + transaction.amount,
        0,
      ),
    )
    .sort((left, right) => right - left);
  const totalSpend = spendByCardholder.reduce((sum, spend) => sum + spend, 0);
  const highValueCohortSize = Math.max(
    1,
    Math.ceil(spendByCardholder.length * 0.2),
  );
  const highValueSpend = spendByCardholder
    .slice(0, highValueCohortSize)
    .reduce((sum, spend) => sum + spend, 0);

  const volumeByDay = new Map<string, number>();
  transactions.forEach((transaction) => {
    const date = new Date(`${transaction.createdAt}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return;
    const day = new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      timeZone: "UTC",
    }).format(date);
    volumeByDay.set(day, (volumeByDay.get(day) ?? 0) + transaction.amount);
  });
  const [topSpendDay = "Emerging", topSpendDayVolume = 0] = [
    ...volumeByDay.entries(),
  ].sort((left, right) => right[1] - left[1])[0] ?? [];

  const topCategoryBridge = [...categoryBridgeCounts.entries()].sort(
    (left, right) => right[1] - left[1],
  )[0];
  const categoryBridge = topCategoryBridge
    ? {
        label: topCategoryBridge[0]
          .split("::")
          .map((category) => capitalize(category).replaceAll("_", " "))
          .join(" + "),
        cardholderCount: topCategoryBridge[1],
      }
    : null;
  const cardholderCount = transactionsByCardholder.size;

  return {
    cardholderCount,
    multiMerchantCount,
    multiMerchantRate: Math.round(
      (multiMerchantCount / Math.max(cardholderCount, 1)) * 100,
    ),
    averageMerchantRelationships:
      merchantRelationshipCount / Math.max(cardholderCount, 1),
    merchantOverlaps,
    rewardReturnCount,
    rewardReturnRate: Math.round(
      (rewardReturnCount / Math.max(rewardCardholders, 1)) * 100,
    ),
    highValueSpendShare: Math.round(
      (highValueSpend / Math.max(totalSpend, 1)) * 100,
    ),
    topSpendDay,
    topSpendDayShare: Math.round(
      (topSpendDayVolume / Math.max(totalSpend, 1)) * 100,
    ),
    categoryBridge,
  };
}

async function requireCsvResponse(response: Response) {
  if (!response.ok) {
    throw new Error(`Graph data request failed (${response.status}).`);
  }
  return response.text();
}

function parsePaygraphDataset(
  distributorId: string,
  transactionCsv: string,
  participantCsv: string,
  merchantCsv: string,
): PaygraphDataset {
  const merchantRows = parseCsv(merchantCsv);
  const participantRows = parseCsv(participantCsv);
  const transactionRows = parseCsv(transactionCsv);

  return {
    merchants: merchantRows.map((row) => ({
      id: row.id,
      distributorId,
      name: row.name,
      category: row.category as Merchant["category"],
      location: row.location,
    })),
    participants: participantRows.map((row) => ({
      id: row.id,
      distributorId,
      alias: row.alias,
      status: row.status as PaygraphParticipant["status"],
    })),
    transactions: transactionRows.map((row) => ({
      id: row.id,
      distributorId,
      merchantId: row.merchant_id,
      cardholderId: row.user_id,
      amount: Number(row.amount),
      currency: row.currency,
      description: row.description,
      createdAt: row.created_at,
    })),
  };
}

function parseCsv(csv: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < csv.length; index += 1) {
    const character = csv[index];
    if (character === '"') {
      if (quoted && csv[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && csv[index + 1] === "\n") index += 1;
      row.push(cell);
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }

  const [headers = [], ...values] = rows;
  return values.map((cells) =>
    Object.fromEntries(
      headers.map((header, index) => [header, cells[index] ?? ""]),
    ),
  );
}

function distributedY(index: number, count: number, span: number) {
  if (count <= 1) return 0;
  return -span / 2 + (index * span) / (count - 1);
}

function averageConnectedY(
  entityId: string,
  kind: "merchant" | "user",
  transactions: Transaction[],
  positions: Map<string, { x: number; y: number }>,
) {
  const connectedPositions = transactions
    .filter((transaction) =>
      kind === "user"
        ? transaction.cardholderId === entityId
        : transaction.merchantId === entityId,
    )
    .map((transaction) => positions.get(transaction.id))
    .filter(
      (position): position is { x: number; y: number } =>
        position !== undefined,
    );

  if (!connectedPositions.length) return 0;
  return (
    connectedPositions.reduce((sum, position) => sum + position.y, 0) /
    connectedPositions.length
  );
}

function getCategory(description: string): TransactionCategory {
  const value = description.toLowerCase();
  if (
    value.includes("redemption") ||
    value.includes("perk") ||
    value.includes("gift")
  ) {
    return "Redemption";
  }
  if (
    value.includes("purchase") ||
    value.includes("ticket") ||
    value.includes("materials")
  ) {
    return "Purchase";
  }
  if (value.includes("earn") || value.includes("reward")) return "Earn";
  return "Adjustment";
}

function formatMoney(value: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: value >= 1000 ? 0 : 2,
  }).format(value);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

function capitalize(value: string) {
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
