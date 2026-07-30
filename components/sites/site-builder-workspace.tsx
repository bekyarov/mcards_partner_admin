"use client";

import {
  useMemo,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  FileCog,
  Globe2,
  GripVertical,
  History,
  Images,
  Loader2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Save,
  Send,
  Settings2,
  ShieldCheck,
  TableProperties,
  Trash2,
} from "lucide-react";
import {
  AdminImmersiveWorkspace,
} from "@/components/admin/immersive-workspace";
import {
  BuilderCanvas,
  BuilderInspectorTabs,
  BuilderViewportControls,
  type BuilderDesktopWidth,
  type BuilderInspectorTab,
  type BuilderPreviewDevice,
} from "@/components/admin/builder-workspace-controls";
import { SiteBuilderLivePreview } from "@/components/sites/site-builder-live-preview";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { CompiledProgramPresentation } from "@/modules/sites/domain/compiler";
import { createDefaultSiteSection } from "@/modules/sites/domain/presets";
import { sectionRegistry } from "@/modules/sites/domain/registry";
import {
  sectionTypeKeys,
  type SectionInstance,
  type SiteDocument,
  type SiteType,
} from "@/modules/sites/domain/site-document";

export type SiteBuilderTool =
  | "overview"
  | "pages"
  | "theme"
  | "seo"
  | "navigation"
  | "content"
  | "media"
  | "data"
  | "governance"
  | "routes"
  | "history"
  | "diagnostics";

type SaveState =
  | "loading"
  | "saved"
  | "dirty"
  | "dirty_immediate"
  | "saving"
  | "conflict"
  | "error";

type PublicationActionState = "idle" | "validating" | "submitting";

type SiteSummary = {
  id: string;
  status: string;
  publicationStatus: string;
  draft: { revision: number };
};

const siteTools: Array<{
  key: SiteBuilderTool;
  label: string;
  icon: typeof Globe2;
}> = [
  { key: "overview", label: "Site overview", icon: Globe2 },
  { key: "pages", label: "Pages & SEO", icon: FileCog },
  { key: "navigation", label: "Navigation & footer", icon: Settings2 },
  { key: "seo", label: "SEO & social defaults", icon: Eye },
  { key: "content", label: "Content library", icon: TableProperties },
  { key: "media", label: "Media library", icon: Images },
  { key: "data", label: "Data bindings", icon: TableProperties },
  { key: "governance", label: "Governance", icon: ShieldCheck },
  { key: "routes", label: "Routes & domains", icon: Globe2 },
  { key: "history", label: "History", icon: History },
  { key: "diagnostics", label: "Diagnostics", icon: AlertCircle },
];

export function SiteBuilderWorkspace({
  canPreview,
  canPublish,
  canWrite,
  document,
  issues,
  message,
  organizationId,
  publicationAction,
  programPresentation,
  selectedPageId,
  selectedSectionId,
  site,
  siteType,
  state,
  onApplyStarterContent,
  onCancelReview,
  onChangeAvailability,
  onOpenPreview,
  onOpenTool,
  onPublish,
  onReload,
  onSave,
  onSelectPage,
  onSelectSection,
  onUpdateDocument,
  onValidate,
}: {
  canPreview: boolean;
  canPublish: boolean;
  canWrite: boolean;
  document: SiteDocument;
  issues: Array<{
    code: string;
    severity: string;
    path: string;
    message: string;
  }>;
  message: string;
  organizationId: string;
  publicationAction: PublicationActionState;
  programPresentation?: CompiledProgramPresentation;
  selectedPageId: string;
  selectedSectionId: string | null;
  site: SiteSummary;
  siteType: SiteType;
  state: SaveState;
  onApplyStarterContent: () => void;
  onCancelReview: () => void;
  onChangeAvailability: (action: "suspend" | "restore") => void;
  onOpenPreview: () => void;
  onOpenTool: (tool: SiteBuilderTool) => void;
  onPublish: () => void;
  onReload: () => void;
  onSave: () => void;
  onSelectPage: (pageId: string) => void;
  onSelectSection: (sectionId: string | null) => void;
  onUpdateDocument: (
    change: (draft: SiteDocument) => void,
    immediate?: boolean
  ) => void;
  onValidate: () => void;
}) {
  const [activeTab, setActiveTab] =
    useState<BuilderInspectorTab>("sections");
  const [device, setDevice] = useState<BuilderPreviewDevice>("desktop");
  const [desktopWidth, setDesktopWidth] =
    useState<BuilderDesktopWidth>("1200");
  const [draggedSectionId, setDraggedSectionId] = useState<string | null>(
    null
  );
  const [focusedIssuePath, setFocusedIssuePath] = useState<string | null>(
    null
  );
  const selectedPage =
    document.pages.find((page) => page.id === selectedPageId) ??
    document.pages[0];
  const selectedSection =
    selectedPage?.sections.find(
      (section) => section.id === selectedSectionId
    ) ?? null;
  const reviewPending =
    siteType === "distributor" &&
    site.publicationStatus === "in_review";
  const releaseApproved =
    siteType === "distributor" &&
    site.publicationStatus === "approved";
  const hasLegacyStarterBlockers = issues.some(
    ({ code }) =>
      code === "site.publication.placeholder_content" ||
      code === "site.publication.signup_handoff_missing"
  );

  const selectSection = (sectionId: string) => {
    setFocusedIssuePath(null);
    onSelectSection(sectionId);
    setActiveTab("content");
  };

  const focusIssue = (path: string) => {
    setFocusedIssuePath(path);
    if (path.startsWith("theme.")) {
      setActiveTab("theme");
      return;
    }
    if (path.startsWith("navigation") || path.startsWith("footer.")) {
      onOpenTool("navigation");
      return;
    }
    const match = /^pages\.(\d+)(?:\.sections\.(\d+))?/.exec(path);
    if (!match) {
      onOpenTool("pages");
      return;
    }
    const page = document.pages[Number(match[1])];
    if (!page) return;
    onSelectPage(page.id);
    const sectionIndex =
      match[2] === undefined ? null : Number(match[2]);
    const section =
      sectionIndex === null ? null : page.sections[sectionIndex] ?? null;
    if (!section) {
      onSelectSection(null);
      onOpenTool("pages");
      return;
    }
    onSelectSection(section.id);
    setActiveTab("content");
  };

  const moveSection = (sectionId: string, targetIndex: number) => {
    if (!selectedPage) return;
    const currentIndex = selectedPage.sections.findIndex(
      (section) => section.id === sectionId
    );
    if (
      currentIndex < 0 ||
      targetIndex < 0 ||
      targetIndex >= selectedPage.sections.length ||
      currentIndex === targetIndex
    ) {
      return;
    }
    onUpdateDocument((draft) => {
      const sections = draft.pages.find(
        (page) => page.id === selectedPage.id
      )!.sections;
      const [moved] = sections.splice(currentIndex, 1);
      sections.splice(targetIndex, 0, moved!);
    }, true);
  };

  const toolbar = (
    <div className="flex w-full items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-semibold">
            {siteType === "agency" ? "Agency site" : "Distributor site"}
          </p>
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] capitalize text-zinc-600">
            {site.publicationStatus.replaceAll("_", " ")}
          </span>
        </div>
        <p
          aria-live="polite"
          className="truncate text-xs text-zinc-500"
        >
          Revision {site.draft.revision} ·{" "}
          {message || "Durable shared draft"}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <BuilderViewportControls
          desktopWidth={desktopWidth}
          device={device}
          onDesktopWidthChange={setDesktopWidth}
          onDeviceChange={setDevice}
        />
        {state === "conflict" ? (
          <Button onClick={onReload} variant="outline">
            Reload
          </Button>
        ) : null}
        <Button
          aria-label="Save draft"
          disabled={!canWrite || state === "saving" || state === "loading"}
          onClick={onSave}
          size="icon"
          variant="outline"
        >
          {state === "saving" ? (
            <Loader2 className="size-4 animate-spin" />
          ) : state === "saved" ? (
            <Check className="size-4" />
          ) : (
            <Save className="size-4" />
          )}
        </Button>
        <Button
          disabled={!canPreview || state !== "saved"}
          onClick={onOpenPreview}
          variant="outline"
        >
          <Eye className="size-4" />
          Preview
        </Button>
        <Button
          disabled={
            !canPublish ||
            state !== "saved" ||
            publicationAction !== "idle" ||
            reviewPending
          }
          onClick={onPublish}
        >
          {publicationAction === "idle" && !reviewPending ? (
            releaseApproved ? (
              <Globe2 className="size-4" />
            ) : (
              <Send className="size-4" />
            )
          ) : reviewPending ? (
            <ShieldCheck className="size-4" />
          ) : (
            <Loader2 className="size-4 animate-spin" />
          )}
          {reviewPending
            ? "In review"
            : releaseApproved
              ? publicationAction === "idle"
                ? "Publish approved"
                : "Publishing…"
            : publicationAction === "validating"
            ? "Checking…"
            : publicationAction === "submitting"
              ? siteType === "agency"
                ? "Publishing…"
                : "Submitting…"
              : siteType === "agency"
                ? "Publish"
                : "Submit for review"}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button aria-label="More site actions" size="icon" variant="outline">
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            {siteTools.map(({ icon: Icon, key, label }) => (
              <DropdownMenuItem key={key} onClick={() => onOpenTool(key)}>
                <Icon className="mr-2 size-4" />
                {label}
              </DropdownMenuItem>
            ))}
            {siteType === "distributor" &&
            site.publicationStatus === "in_review" ? (
              <DropdownMenuItem onClick={onCancelReview}>
                Cancel pending review
              </DropdownMenuItem>
            ) : null}
            {site.status === "active" ? (
              <DropdownMenuItem
                disabled={!canPublish}
                onClick={() => onChangeAvailability("suspend")}
              >
                Suspend public site
              </DropdownMenuItem>
            ) : site.status === "suspended" ? (
              <DropdownMenuItem
                disabled={!canPublish}
                onClick={() => onChangeAvailability("restore")}
              >
                Restore public site
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );

  const inspector = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-zinc-200 p-4">
        <select
          aria-label="Page"
          className="h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm font-semibold"
          onChange={(event) => {
            onSelectPage(event.target.value);
            onSelectSection(null);
            setActiveTab("sections");
          }}
          value={selectedPage?.id ?? ""}
        >
          {document.pages.map((page) => (
            <option key={page.id} value={page.id}>
              {page.name}
              {!page.enabled ? " (hidden)" : ""}
            </option>
          ))}
        </select>
        <div className="mt-3">
          <BuilderInspectorTabs
            activeTab={activeTab}
            onChange={setActiveTab}
          />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {activeTab === "sections" && selectedPage ? (
          <SectionsInspector
            draggedSectionId={draggedSectionId}
            onDragEnd={() => setDraggedSectionId(null)}
            onDragStart={setDraggedSectionId}
            onDrop={(targetIndex) => {
              if (draggedSectionId) {
                moveSection(draggedSectionId, targetIndex);
              }
              setDraggedSectionId(null);
            }}
            onMove={moveSection}
            onSelect={selectSection}
            onUpdateDocument={onUpdateDocument}
            readOnly={!canWrite}
            selectedPage={selectedPage}
            selectedSectionId={selectedSectionId}
            siteType={siteType}
          />
        ) : null}
        {activeTab === "content" ? (
          selectedSection && selectedPage ? (
            <SectionContentInspector
              key={selectedSection.id}
              onOpenData={() => onOpenTool("data")}
              onOpenGovernance={() => onOpenTool("governance")}
              onOpenMedia={() => onOpenTool("media")}
              onUpdateDocument={onUpdateDocument}
              pageId={selectedPage.id}
              readOnly={!canWrite}
              focusedIssuePath={focusedIssuePath}
              section={selectedSection}
            />
          ) : (
            <EmptyInspector
              detail="Select a section in the canvas or Sections tab to edit its content."
              title="No section selected"
            />
          )
        ) : null}
        {activeTab === "theme" ? (
          <ThemeInspector
            document={document}
            onOpenMedia={() => onOpenTool("media")}
            onUpdateDocument={onUpdateDocument}
            readOnly={!canWrite}
          />
        ) : null}
      </div>
      <div className="shrink-0 border-t border-zinc-200 p-3">
        <details
          className="mb-2 rounded-lg border border-zinc-200"
          open={issues.length > 0 || undefined}
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 text-sm font-semibold">
            <span className="flex items-center gap-2">
              {issues.some(({ severity }) => severity === "error") ? (
                <AlertCircle className="size-4 text-red-600" />
              ) : (
                <Check className="size-4 text-emerald-600" />
              )}
              Publication readiness
            </span>
            <span className="text-xs font-normal text-zinc-500">
              {issues.length ? `${issues.length} issues` : "Not checked"}
            </span>
          </summary>
          <div className="space-y-2 border-t border-zinc-200 p-3">
            <Button
              className="w-full"
              onClick={onValidate}
              size="sm"
              variant="outline"
            >
              Check publication
            </Button>
            {canWrite && hasLegacyStarterBlockers ? (
              <div className="rounded-md border border-blue-200 bg-blue-50 p-2.5">
                <p className="text-xs text-blue-950">
                  This draft uses the previous setup content. Replace it with
                  the complete publication-ready starter, then make only the
                  edits your organization needs.
                </p>
                <Button
                  className="mt-2 w-full"
                  onClick={onApplyStarterContent}
                  size="sm"
                  type="button"
                >
                  <RefreshCw className="size-4" />
                  Use ready starter content
                </Button>
              </div>
            ) : null}
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {issues.map((issue, index) => (
                <button
                  className={cn(
                    "block w-full min-w-0 rounded-md p-2 text-left text-xs transition hover:ring-2 hover:ring-current/20",
                    issue.severity === "error"
                      ? "bg-red-50 text-red-900"
                      : "bg-amber-50 text-amber-900"
                  )}
                  key={`${issue.code}:${issue.path}:${index}`}
                  onClick={() => focusIssue(issue.path)}
                  type="button"
                >
                  <p className="font-medium">{issue.message}</p>
                  <p className="mt-0.5 break-words opacity-60 [overflow-wrap:anywhere]">
                    {issue.path}
                  </p>
                  <span className="mt-1.5 block font-medium underline underline-offset-2">
                    Open affected content
                  </span>
                </button>
              ))}
            </div>
          </div>
        </details>
        <Button
          className="w-full justify-start"
          onClick={() => onOpenTool("overview")}
          variant="ghost"
        >
          <Settings2 className="size-4" />
          Site settings, domains & history
        </Button>
      </div>
    </div>
  );

  return (
    <AdminImmersiveWorkspace
      inspector={inspector}
      mobileInspector={inspector}
      toolbar={toolbar}
    >
      <BuilderCanvas desktopWidth={desktopWidth} device={device}>
        <SiteBuilderLivePreview
          document={document}
          onSelectPage={onSelectPage}
          onSelectSection={selectSection}
          organizationId={organizationId}
          revision={site.draft.revision}
          selectedPageId={selectedPage?.id ?? ""}
          selectedSectionId={selectedSectionId}
          siteId={site.id}
          siteType={siteType}
          programPresentation={programPresentation}
        />
      </BuilderCanvas>
    </AdminImmersiveWorkspace>
  );
}

export function SiteBuilderToolWorkspace({
  activeTool,
  canPreview,
  canPublish,
  canWrite,
  children,
  message,
  publicationAction,
  site,
  siteType,
  state,
  onCancelReview,
  onChangeAvailability,
  onOpenPreview,
  onOpenTool,
  onPublish,
  onReload,
  onSave,
}: {
  activeTool: SiteBuilderTool;
  canPreview: boolean;
  canPublish: boolean;
  canWrite: boolean;
  children: ReactNode;
  message: string;
  publicationAction: PublicationActionState;
  site: SiteSummary;
  siteType: SiteType;
  state: SaveState;
  onCancelReview: () => void;
  onChangeAvailability: (action: "suspend" | "restore") => void;
  onOpenPreview: () => void;
  onOpenTool: (tool: "editor" | SiteBuilderTool) => void;
  onPublish: () => void;
  onReload: () => void;
  onSave: () => void;
}) {
  const releaseApproved =
    siteType === "distributor" &&
    site.publicationStatus === "approved";
  const toolbar = (
    <div className="flex w-full items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <Button
            className="-ml-2"
            onClick={() => onOpenTool("editor")}
            variant="ghost"
          >
            <ChevronUp className="-rotate-90 size-4" />
            Visual editor
          </Button>
          <span className="text-zinc-300">/</span>
          <p className="truncate text-sm font-semibold">
            {siteTools.find(({ key }) => key === activeTool)?.label}
          </p>
        </div>
        <p className="truncate pl-2 text-xs text-zinc-500">
          Revision {site.draft.revision} ·{" "}
          {message || "Durable shared draft"}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {state === "conflict" ? (
          <Button onClick={onReload} variant="outline">
            Reload draft
          </Button>
        ) : null}
        <Button
          aria-label="Save draft"
          disabled={!canWrite || state === "saving" || state === "loading"}
          onClick={onSave}
          size="icon"
          variant="outline"
        >
          {state === "saving" ? (
            <Loader2 className="size-4 animate-spin" />
          ) : state === "saved" ? (
            <Check className="size-4" />
          ) : (
            <Save className="size-4" />
          )}
        </Button>
        <Button
          disabled={!canPreview || state !== "saved"}
          onClick={onOpenPreview}
          variant="outline"
        >
          <Eye className="size-4" />
          Preview
        </Button>
        <Button
          disabled={
            !canPublish ||
            state !== "saved" ||
            publicationAction !== "idle" ||
            (siteType === "distributor" &&
              site.publicationStatus === "in_review")
          }
          onClick={onPublish}
        >
          {publicationAction === "idle" &&
          !(
            siteType === "distributor" &&
            site.publicationStatus === "in_review"
          ) ? (
            releaseApproved ? (
              <Globe2 className="size-4" />
            ) : (
              <Send className="size-4" />
            )
          ) : siteType === "distributor" &&
            site.publicationStatus === "in_review" ? (
            <ShieldCheck className="size-4" />
          ) : (
            <Loader2 className="size-4 animate-spin" />
          )}
          {siteType === "distributor" &&
          site.publicationStatus === "in_review"
            ? "In review"
            : releaseApproved
              ? publicationAction === "idle"
                ? "Publish approved"
                : "Publishing…"
            : publicationAction === "validating"
            ? "Checking…"
            : publicationAction === "submitting"
              ? siteType === "agency"
                ? "Publishing…"
                : "Submitting…"
              : siteType === "agency"
                ? "Publish"
                : "Submit for review"}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              aria-label="More publication actions"
              size="icon"
              variant="outline"
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {site.status === "active" ? (
              <DropdownMenuItem
                disabled={!canPublish}
                onClick={() => onChangeAvailability("suspend")}
              >
                Suspend public site
              </DropdownMenuItem>
            ) : site.status === "suspended" ? (
              <DropdownMenuItem
                disabled={!canPublish}
                onClick={() => onChangeAvailability("restore")}
              >
                Restore public site
              </DropdownMenuItem>
            ) : null}
            {siteType === "distributor" &&
            site.publicationStatus === "in_review" ? (
              <DropdownMenuItem
                disabled={!canPublish}
                onClick={onCancelReview}
              >
                Cancel pending review
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
  const inspector = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-zinc-200 p-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Site management
        </p>
        <h2 className="mt-1 text-xl font-semibold">Settings & operations</h2>
        <p className="mt-1 text-sm text-zinc-500">
          All site-wide configuration remains tied to this exact draft.
        </p>
      </div>
      <nav
        aria-label="Site builder settings"
        className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3"
      >
        <button
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-zinc-100"
          onClick={() => onOpenTool("editor")}
          type="button"
        >
          <ChevronUp className="-rotate-90 size-4" />
          Visual editor
        </button>
        <div className="my-2 border-t border-zinc-200" />
        {siteTools.map(({ icon: Icon, key, label }) => (
          <button
            aria-current={activeTool === key ? "page" : undefined}
            className={cn(
              "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors",
              activeTool === key
                ? "bg-zinc-950 text-white"
                : "hover:bg-zinc-100"
            )}
            key={key}
            onClick={() => onOpenTool(key)}
            type="button"
          >
            <Icon className="size-4" />
            {label}
          </button>
        ))}
      </nav>
      {!canWrite ? (
        <div className="m-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
          Your workspace role has read-only site access.
        </div>
      ) : null}
    </div>
  );

  return (
    <AdminImmersiveWorkspace
      inspector={inspector}
      mobileInspector={inspector}
      toolbar={toolbar}
    >
      <div className="h-full min-h-0 overflow-y-auto bg-zinc-100">
        {children}
      </div>
    </AdminImmersiveWorkspace>
  );
}

function SectionsInspector({
  draggedSectionId,
  onDragEnd,
  onDragStart,
  onDrop,
  onMove,
  onSelect,
  onUpdateDocument,
  readOnly,
  selectedPage,
  selectedSectionId,
  siteType,
}: {
  draggedSectionId: string | null;
  onDragEnd: () => void;
  onDragStart: (sectionId: string) => void;
  onDrop: (targetIndex: number) => void;
  onMove: (sectionId: string, targetIndex: number) => void;
  onSelect: (sectionId: string) => void;
  onUpdateDocument: (
    change: (draft: SiteDocument) => void,
    immediate?: boolean
  ) => void;
  readOnly: boolean;
  selectedPage: SiteDocument["pages"][number];
  selectedSectionId: string | null;
  siteType: SiteType;
}) {
  const availableSections = useMemo(
    () =>
      sectionTypeKeys.filter((type) => {
        const registration = sectionRegistry[type];
        return (
          registration.allowedSiteTypes.includes(siteType) &&
          registration.allowedPageTypes.includes(selectedPage.pageType) &&
          (!registration.maximumPerPage ||
            selectedPage.sections.filter((section) => section.type === type)
              .length < registration.maximumPerPage)
        );
      }),
    [selectedPage, siteType]
  );

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="font-semibold">Page sections</h2>
          <p className="text-xs text-zinc-500">
            Drag or use the arrow controls to reorder.
          </p>
        </div>
        <select
          aria-label="Add section"
          className="h-9 max-w-36 rounded-lg border border-zinc-200 bg-white px-2 text-xs font-semibold"
          onChange={(event) => {
            const type = event.target.value as SectionInstance["type"];
            if (!type) return;
            const section = createDefaultSiteSection(type, siteType);
            onUpdateDocument((draft) => {
              draft.pages
                .find((page) => page.id === selectedPage.id)!
                .sections.push(section);
            }, true);
            onSelect(section.id);
            event.target.value = "";
          }}
          disabled={readOnly}
          value=""
        >
          <option value="">+ Add</option>
          {availableSections.map((type) => (
            <option key={type} value={type}>
              {sectionRegistry[type].name}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-2">
        {selectedPage.sections.map((section, index) => {
          const selected = selectedSectionId === section.id;
          return (
            <div
              className={cn(
                "group rounded-xl border bg-white transition",
                selected
                  ? "border-zinc-900 ring-1 ring-zinc-900"
                  : "border-zinc-200 hover:border-zinc-300",
                draggedSectionId === section.id && "opacity-50"
              )}
              draggable={!readOnly}
              key={section.id}
              onDragEnd={onDragEnd}
              onDragOver={(event: DragEvent<HTMLDivElement>) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
              }}
              onDragStart={(event: DragEvent<HTMLDivElement>) => {
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", section.id);
                onDragStart(section.id);
              }}
              onDrop={(event: DragEvent<HTMLDivElement>) => {
                event.preventDefault();
                onDrop(index);
              }}
            >
              <button
                className="flex w-full items-center gap-2 px-3 py-3 text-left"
                onClick={() => onSelect(section.id)}
                onKeyDown={(event) => {
                  if (!event.altKey) return;
                  if (event.key === "ArrowUp") {
                    event.preventDefault();
                    onMove(section.id, index - 1);
                  }
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    onMove(section.id, index + 1);
                  }
                }}
                type="button"
              >
                <GripVertical
                  aria-hidden="true"
                  className="size-4 shrink-0 cursor-grab text-zinc-400"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {sectionRegistry[section.type].name}
                  </span>
                  <span className="block text-xs capitalize text-zinc-500">
                    {section.enabled ? "Visible" : "Hidden"} · Position{" "}
                    {index + 1}
                  </span>
                </span>
                <span
                  aria-label={section.enabled ? "Visible" : "Hidden"}
                  className="text-zinc-500"
                >
                  {section.enabled ? (
                    <Eye className="size-4" />
                  ) : (
                    <EyeOff className="size-4" />
                  )}
                </span>
              </button>
              {selected ? (
                <div className="flex items-center gap-1 border-t border-zinc-100 px-2 py-1.5">
                  <Button
                    aria-label="Move section up"
                    disabled={readOnly || index === 0}
                    onClick={() => onMove(section.id, index - 1)}
                    size="icon"
                    variant="ghost"
                  >
                    <ChevronUp className="size-4" />
                  </Button>
                  <Button
                    aria-label="Move section down"
                    disabled={
                      readOnly ||
                      index === selectedPage.sections.length - 1
                    }
                    onClick={() => onMove(section.id, index + 1)}
                    size="icon"
                    variant="ghost"
                  >
                    <ChevronDown className="size-4" />
                  </Button>
                  <Button
                    aria-label={section.enabled ? "Hide section" : "Show section"}
                    disabled={readOnly}
                    onClick={() =>
                      onUpdateDocument((draft) => {
                        const target = draft.pages
                          .find((page) => page.id === selectedPage.id)!
                          .sections.find(
                            (candidate) => candidate.id === section.id
                          )!;
                        target.enabled = !target.enabled;
                      }, true)
                    }
                    size="icon"
                    variant="ghost"
                  >
                    {section.enabled ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </Button>
                  <Button
                    aria-label="Duplicate section"
                    disabled={
                      readOnly ||
                      (sectionRegistry[section.type].maximumPerPage !==
                        undefined &&
                      selectedPage.sections.filter(
                        (candidate) => candidate.type === section.type
                      ).length >=
                        sectionRegistry[section.type].maximumPerPage!)
                    }
                    onClick={() =>
                      onUpdateDocument((draft) => {
                        const sections = draft.pages.find(
                          (page) => page.id === selectedPage.id
                        )!.sections;
                        const copy = structuredClone(sections[index]!);
                        copy.id = crypto.randomUUID();
                        sections.splice(index + 1, 0, copy);
                        onSelect(copy.id);
                      }, true)
                    }
                    size="icon"
                    variant="ghost"
                  >
                    <Copy className="size-4" />
                  </Button>
                  <Button
                    aria-label="Delete section"
                    className="ml-auto text-red-600 hover:text-red-700"
                    disabled={readOnly}
                    onClick={() =>
                      onUpdateDocument((draft) => {
                        draft.pages
                          .find((page) => page.id === selectedPage.id)!
                          .sections.splice(index, 1);
                      }, true)
                    }
                    size="icon"
                    variant="ghost"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SectionContentInspector({
  focusedIssuePath,
  onOpenData,
  onOpenGovernance,
  onOpenMedia,
  onUpdateDocument,
  pageId,
  readOnly,
  section,
}: {
  focusedIssuePath: string | null;
  onOpenData: () => void;
  onOpenGovernance: () => void;
  onOpenMedia: () => void;
  onUpdateDocument: (
    change: (draft: SiteDocument) => void,
    immediate?: boolean
  ) => void;
  pageId: string;
  readOnly: boolean;
  section: SectionInstance;
}) {
  const updateSection = (change: (target: SectionInstance) => void) =>
    onUpdateDocument((draft) => {
      const target = draft.pages
        .find((page) => page.id === pageId)!
        .sections.find((candidate) => candidate.id === section.id)!;
      change(target);
    });
  const updateContentPath = (path: Array<string | number>, value: unknown) =>
    updateSection((target) => {
      let container: unknown = target.content;
      path.slice(0, -1).forEach((key) => {
        container = (container as Record<string | number, unknown>)[key];
      });
      (container as Record<string | number, unknown>)[path.at(-1)!] = value;
    });

  return (
    <div className="space-y-5 p-5">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Edit section
        </p>
        <h2 className="mt-1 text-xl font-semibold">
          {sectionRegistry[section.type].name}
        </h2>
        <p className="mt-1 text-xs text-zinc-500">
          {sectionRegistry[section.type].purpose}
        </p>
      </div>
      {!readOnly ? null : (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
          You have read-only access. Preview and editing controls are limited
          by your workspace permissions.
        </div>
      )}
      {focusedIssuePath ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
          <p className="font-semibold">Publication blocker</p>
          <p className="mt-1 break-words text-xs opacity-70 [overflow-wrap:anywhere]">
            {focusedIssuePath}
          </p>
        </div>
      ) : null}
      <fieldset className="space-y-5" disabled={readOnly}>
      <label className="block text-sm font-medium">
        Variant
        <select
          className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 capitalize"
          onChange={(event) =>
            updateSection((target) => {
              target.variant = event.target.value;
            })
          }
          value={section.variant}
        >
          {sectionRegistry[section.type].variants.map((variant) => (
            <option key={variant} value={variant}>
              {variant.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </label>
      <div className="space-y-4">
        <PrimitiveFields
          onChange={updateContentPath}
          path={[]}
          value={section.content}
        />
      </div>
      <details
        className="rounded-xl border border-zinc-200"
        open={focusedIssuePath ? true : undefined}
      >
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">
          Advanced structured content
        </summary>
        <div className="border-t border-zinc-200 p-3">
          <textarea
            className="min-h-72 w-full rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs"
            defaultValue={JSON.stringify(section.content, null, 2)}
            onBlur={(event) => {
              try {
                const content = JSON.parse(event.target.value);
                updateSection((target) => {
                  target.content = content;
                });
              } catch {
                event.target.setCustomValidity("Content must be valid JSON");
                event.target.reportValidity();
              }
            }}
            onInput={(event) => event.currentTarget.setCustomValidity("")}
          />
        </div>
      </details>
      <details className="rounded-xl border border-zinc-200">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">
          Layout & appearance
        </summary>
        <div className="grid gap-4 border-t border-zinc-200 p-4">
          {(
            [
              ["width", ["contained", "wide", "full"]],
              ["tone", ["default", "subtle", "brand", "contrast"]],
              ["spacing", ["none", "compact", "normal", "spacious"]],
              ["alignment", ["left", "center"]],
            ] as const
          ).map(([field, values]) => (
            <label className="text-sm font-medium" key={field}>
              <span className="capitalize">{field}</span>
              <select
                className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 capitalize"
                onChange={(event) =>
                  updateSection((target) => {
                    if (event.target.value) {
                      Object.assign(target.appearance, {
                        [field]: event.target.value,
                      });
                    } else {
                      delete target.appearance[field];
                    }
                  })
                }
                value={section.appearance[field] ?? ""}
              >
                <option value="">Theme default</option>
                {values.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label className="text-sm font-medium">
            Anchor ID
            <Input
              className="mt-1.5"
              onChange={(event) =>
                updateSection((target) => {
                  if (event.target.value) {
                    target.appearance.anchorId = event.target.value;
                  } else {
                    delete target.appearance.anchorId;
                  }
                })
              }
              value={section.appearance.anchorId ?? ""}
            />
          </label>
        </div>
      </details>
      </fieldset>
      <div>
        <h3 className="text-sm font-semibold">Connected resources</h3>
        {Object.keys(section.bindings ?? {}).length ? (
          <div className="mt-2 flex flex-wrap gap-2">
            {Object.keys(section.bindings ?? {}).map((binding) => (
              <span
                className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800"
                key={binding}
              >
                {binding.replaceAll("_", " ")}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-xs text-zinc-500">
            This section currently uses local content only.
          </p>
        )}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Button onClick={onOpenMedia} size="sm" variant="outline">
            Media
          </Button>
          <Button
            disabled={
              sectionRegistry[section.type].supportedBindings.length === 0
            }
            onClick={onOpenData}
            size="sm"
            variant="outline"
          >
            Bindings
          </Button>
          <Button onClick={onOpenGovernance} size="sm" variant="outline">
            Governance
          </Button>
        </div>
      </div>
    </div>
  );
}

function PrimitiveFields({
  onChange,
  path,
  value,
  depth = 0,
}: {
  onChange: (path: Array<string | number>, value: unknown) => void;
  path: Array<string | number>;
  value: unknown;
  depth?: number;
}) {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    depth > 2
  ) {
    return null;
  }

  return Object.entries(value).map(([key, entry]) => {
    if (
      key === "id" ||
      key === "mode" ||
      key === "schemaVersion" ||
      key === "type" ||
      key === "definitionVersion" ||
      key.endsWith("Id")
    ) {
      return null;
    }
    const fieldPath = [...path, key];
    const label = key
      .replaceAll(/([a-z])([A-Z])/g, "$1 $2")
      .replaceAll("_", " ");
    if (typeof entry === "string") {
      const enumOptions =
        key === "style"
          ? ["primary", "secondary", "text"]
          : key === "action"
            ? ["signup", "contact", "login"]
            : null;
      if (enumOptions?.includes(entry)) {
        return (
          <label className="block text-sm font-medium capitalize" key={key}>
            {label}
            <select
              className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 capitalize"
              onChange={(event) => onChange(fieldPath, event.target.value)}
              value={entry}
            >
              {enumOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        );
      }
      const multiline = entry.length > 90 || /description|body|text/i.test(key);
      return (
        <label className="block text-sm font-medium capitalize" key={key}>
          {label}
          {multiline ? (
            <textarea
              className="mt-1.5 min-h-24 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
              onChange={(event) => onChange(fieldPath, event.target.value)}
              value={entry}
            />
          ) : (
            <Input
              className="mt-1.5"
              onChange={(event) => onChange(fieldPath, event.target.value)}
              value={entry}
            />
          )}
        </label>
      );
    }
    if (typeof entry === "boolean") {
      return (
        <label
          className="flex items-center gap-2 text-sm font-medium capitalize"
          key={key}
        >
          <input
            checked={entry}
            onChange={(event) => onChange(fieldPath, event.target.checked)}
            type="checkbox"
          />
          {label}
        </label>
      );
    }
    if (typeof entry === "number") {
      return (
        <label className="block text-sm font-medium capitalize" key={key}>
          {label}
          <Input
            className="mt-1.5"
            onChange={(event) =>
              onChange(fieldPath, Number(event.target.value))
            }
            type="number"
            value={entry}
          />
        </label>
      );
    }
    if (Array.isArray(entry)) {
      return null;
    }
    if (entry && typeof entry === "object") {
      return (
        <fieldset
          className="space-y-4 rounded-xl border border-zinc-200 p-4"
          key={key}
        >
          <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">
            {label}
          </legend>
          <PrimitiveFields
            depth={depth + 1}
            onChange={onChange}
            path={fieldPath}
            value={entry}
          />
        </fieldset>
      );
    }
    return null;
  });
}

function ThemeInspector({
  document,
  onOpenMedia,
  onUpdateDocument,
  readOnly,
}: {
  document: SiteDocument;
  onOpenMedia: () => void;
  onUpdateDocument: (
    change: (draft: SiteDocument) => void,
    immediate?: boolean
  ) => void;
  readOnly: boolean;
}) {
  return (
    <div className="space-y-6 p-5">
      {!readOnly ? null : (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
          Theme values are read-only for your current workspace role.
        </div>
      )}
      <fieldset className="space-y-6" disabled={readOnly}>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
          Site-wide
        </p>
        <h2 className="mt-1 text-xl font-semibold">Theme</h2>
      </div>
      <div>
        <h3 className="text-sm font-semibold">Brand colors</h3>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {(
            [
              "primary",
              "secondary",
              "accent",
              "background",
              "surface",
              "text",
              "mutedText",
              "border",
            ] as const
          ).map((key) => (
            <label className="text-xs font-medium capitalize" key={key}>
              {key.replace(/([A-Z])/g, " $1")}
              <span className="mt-1 flex h-10 items-center gap-2 rounded-lg border border-zinc-200 px-2">
                <input
                  aria-label={`${key} color`}
                  className="size-6 cursor-pointer border-0 bg-transparent p-0"
                  onChange={(event) =>
                    onUpdateDocument((draft) => {
                      draft.theme.colors[key] = event.target.value;
                    })
                  }
                  type="color"
                  value={document.theme.colors[key]}
                />
                <span className="font-mono text-[11px] uppercase">
                  {document.theme.colors[key]}
                </span>
              </span>
            </label>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <ThemeSelect
          label="Heading font"
          onChange={(value) =>
            onUpdateDocument((draft) => {
              draft.theme.typography.headingFont = value;
            })
          }
          options={["geist", "inter", "source_sans_3", "merriweather"]}
          value={document.theme.typography.headingFont}
        />
        <ThemeSelect
          label="Body font"
          onChange={(value) =>
            onUpdateDocument((draft) => {
              draft.theme.typography.bodyFont = value;
            })
          }
          options={["geist", "inter", "source_sans_3", "merriweather"]}
          value={document.theme.typography.bodyFont}
        />
        <ThemeSelect
          label="Type scale"
          onChange={(value) =>
            onUpdateDocument((draft) => {
              draft.theme.typography.scale =
                value as SiteDocument["theme"]["typography"]["scale"];
            })
          }
          options={["compact", "default", "expressive"]}
          value={document.theme.typography.scale}
        />
        <ThemeSelect
          label="Corner radius"
          onChange={(value) =>
            onUpdateDocument((draft) => {
              draft.theme.shape.radius =
                value as SiteDocument["theme"]["shape"]["radius"];
            })
          }
          options={["none", "small", "medium", "large"]}
          value={document.theme.shape.radius}
        />
        <ThemeSelect
          label="Button style"
          onChange={(value) =>
            onUpdateDocument((draft) => {
              draft.theme.shape.buttonStyle =
                value as SiteDocument["theme"]["shape"]["buttonStyle"];
            })
          }
          options={["square", "rounded", "pill"]}
          value={document.theme.shape.buttonStyle}
        />
        <ThemeSelect
          label="Card style"
          onChange={(value) =>
            onUpdateDocument((draft) => {
              draft.theme.shape.cardStyle =
                value as SiteDocument["theme"]["shape"]["cardStyle"];
            })
          }
          options={["flat", "bordered", "elevated"]}
          value={document.theme.shape.cardStyle}
        />
        <ThemeSelect
          label="Spacing"
          onChange={(value) =>
            onUpdateDocument((draft) => {
              draft.theme.spacing.density =
                value as SiteDocument["theme"]["spacing"]["density"];
            })
          }
          options={["compact", "comfortable", "spacious"]}
          value={document.theme.spacing.density}
        />
      </div>
      <Button className="w-full" onClick={onOpenMedia} variant="outline">
        <Images className="size-4" />
        Manage logos and media
      </Button>
      </fieldset>
    </div>
  );
}

function ThemeSelect({
  label,
  onChange,
  options,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  options: string[];
  value: string;
}) {
  return (
    <label className="text-xs font-medium">
      {label}
      <select
        className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-2 text-sm capitalize"
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option.replaceAll("_", " ")}
          </option>
        ))}
      </select>
    </label>
  );
}

function EmptyInspector({
  detail,
  title,
}: {
  detail: string;
  title: string;
}) {
  return (
    <div className="grid min-h-64 place-items-center p-8 text-center">
      <div>
        <div className="mx-auto grid size-11 place-items-center rounded-full bg-zinc-100">
          <Plus className="size-5 text-zinc-500" />
        </div>
        <p className="mt-3 font-semibold">{title}</p>
        <p className="mt-1 text-sm text-zinc-500">{detail}</p>
      </div>
    </div>
  );
}
