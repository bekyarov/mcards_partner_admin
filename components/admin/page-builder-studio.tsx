"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ChangeEvent, CSSProperties } from "react";
import Image from "next/image";
import { createPortal } from "react-dom";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  FORMAT_TEXT_COMMAND,
  REDO_COMMAND,
  UNDO_COMMAND,
  type EditorState,
} from "lexical";
import {
  BadgeCheck,
  Blocks,
  Bold,
  Code2,
  CreditCard,
  FileText,
  Eye,
  EyeOff,
  GripVertical,
  ImageIcon,
  Italic,
  Monitor,
  Palette,
  PanelRight,
  Plus,
  Redo2,
  Save,
  Smartphone,
  Sparkles,
  Strikethrough,
  Type,
  Underline,
  Undo2,
  Upload,
} from "lucide-react";

import {
  NetworkBrandPage,
  cardBackgroundPresets,
  getPageSectionContent,
  networks,
  pageSectionOptions,
  type CardNetworkConfig,
  type NetworkSiteProfile,
  type NetworkSiteType,
  type PageSectionId,
  type SectionContent,
} from "@/components/network-brand-page";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { partnerSiteNetworkConfig } from "./page-builder-data";

type InspectorTab = "content" | "theme";
type PreviewSize = "desktop" | "mobile";
type DesktopPreviewWidth = "960" | "1200" | "1440" | "full";
type BuilderTab = "pages" | "content";
type BuilderSidePanelTab = "sections" | "content" | "theme";
type BuilderPage = "homepage" | "signup";
type ContentLibraryTab = "text" | "assets";
type BuiltInReusableBlockId = "hero-copy" | "cta-row" | "feature-bullets" | "admin-modules" | "member-benefits" | "offer-cards";
type CustomReusableBlockId = `custom-${string}`;
type ReusableBlockId = BuiltInReusableBlockId | CustomReusableBlockId;
type ReusableBlockOption = { id: ReusableBlockId; label: string; detail: string; type: string; text?: string };
type SignupSectionId = "signup-form" | "signup-benefits" | "signup-eligibility" | "signup-trust" | "signup-faq";
type EditorSectionId = PageSectionId | SignupSectionId;
type SelectableEditorSectionId = EditorSectionId | "hero";
type EditorSectionOption<T extends EditorSectionId = EditorSectionId> = { id: T; label: string };
type DragState = {
  id: EditorSectionId;
  pointerY: number;
  offsetY: number;
  rect: DOMRect;
};

const previewStorageKey = "mcards-network-builder-preview";
export const pageBuilderSidebarSlotId = "network-landing-builder-sidebar";
export const pageBuilderTopbarSlotId = "network-landing-builder-topbar";

function subscribeToSidebarSlot(onStoreChange: () => void) {
  const frame = window.requestAnimationFrame(onStoreChange);
  return () => window.cancelAnimationFrame(frame);
}

function getSidebarSlotSnapshot() {
  return document.getElementById(pageBuilderSidebarSlotId);
}

function getTopbarSlotSnapshot() {
  return document.getElementById(pageBuilderTopbarSlotId);
}

function getServerSidebarSlotSnapshot() {
  return null;
}

const builderPageOptions: { id: BuilderPage; label: string }[] = [
  { id: "homepage", label: "Homepage" },
  { id: "signup", label: "Signup" },
];

function getBuilderPageOptions(siteType: NetworkSiteType): { id: BuilderPage; label: string }[] {
  return siteType === "partner"
    ? [
        { id: "homepage", label: "Homepage" },
        { id: "signup", label: "Application" },
      ]
    : builderPageOptions;
}

const desktopPreviewWidthOptions: { id: DesktopPreviewWidth; label: string; className: string }[] = [
  { id: "960", label: "960", className: "max-w-[960px]" },
  { id: "1200", label: "1200", className: "max-w-[1200px]" },
  { id: "1440", label: "1440", className: "max-w-[1440px]" },
  { id: "full", label: "Full", className: "max-w-none" },
];

const signupSectionOptions: EditorSectionOption<SignupSectionId>[] = [
  { id: "signup-form", label: "Signup Form" },
  { id: "signup-benefits", label: "Supporter Benefits" },
  { id: "signup-eligibility", label: "Eligibility" },
  { id: "signup-trust", label: "Trust & Security" },
  { id: "signup-faq", label: "FAQ" },
];

const reusableBlockOptions: ReusableBlockOption[] = [
  { id: "hero-copy", label: "Hero copy", detail: "Headline, subheadline, and intro tone", type: "Copy" },
  { id: "cta-row", label: "CTA row", detail: "Primary and secondary actions", type: "Actions" },
  { id: "feature-bullets", label: "Feature bullets", detail: "Short proof points for hero and forms", type: "List" },
  { id: "admin-modules", label: "Admin modules", detail: "Portal capabilities for operator sections", type: "List" },
  { id: "member-benefits", label: "Supporter benefits", detail: "Reusable supporter-facing value props", type: "List" },
  { id: "offer-cards", label: "Offer cards", detail: "Reusable promotion cards and metrics", type: "Cards" },
];

function isPageSectionId(sectionId: SelectableEditorSectionId): sectionId is PageSectionId {
  return sectionId !== "hero" && pageSectionOptions.some((section) => section.id === sectionId);
}

function cloneNetwork(network: CardNetworkConfig): CardNetworkConfig {
  const siteProfiles = createSiteProfiles(network);
  const siteType = network.siteType ?? "distributor";

  return {
    ...JSON.parse(JSON.stringify(network)),
    siteType,
    siteProfiles: {
      ...siteProfiles,
      ...network.siteProfiles,
    },
    enabledSections: network.enabledSections ?? pageSectionOptions.map((section) => section.id),
    sectionOrder: network.sectionOrder ?? pageSectionOptions.map((section) => section.id),
  };
}

function createSiteProfiles(network: CardNetworkConfig): Record<NetworkSiteType, NetworkSiteProfile> {
  return {
    partner: {
      label: "Partner site",
      audience: "Organizations launching their own card networks",
      goal: "Convert organizations into card-network applications and onboarding starts",
      headline: "Launch card networks for organizations you support",
      subheadline: "Give each organization branded cards, supporter apps, rewards, and reporting without building financial infrastructure.",
      primaryCta: "Create a card network",
      secondaryCta: "Talk to us",
    },
    distributor: {
      label: "Distributor site",
      audience: network.audience,
      goal: "Convert eligible end users into cardholders and active supporters",
      headline: network.headline,
      subheadline: network.subheadline,
      primaryCta: network.primaryCta,
      secondaryCta: network.secondaryCta,
    },
  };
}

function getInitialNetworkForSiteType(siteType?: NetworkSiteType) {
  return siteType === "partner" ? partnerSiteNetworkConfig : networks[0];
}

function applySiteProfile(network: CardNetworkConfig, siteType: NetworkSiteType): CardNetworkConfig {
  const siteProfiles = {
    ...createSiteProfiles(network),
    ...network.siteProfiles,
  };
  const profile = siteProfiles[siteType];

  return {
    ...network,
    siteType,
    siteProfiles,
    audience: profile.audience,
    headline: profile.headline,
    subheadline: profile.subheadline,
    primaryCta: profile.primaryCta,
    secondaryCta: profile.secondaryCta,
  };
}

export type PageBuilderStudioProps = {
  siteType?: NetworkSiteType;
  mode?: "standalone" | "embedded" | "adminSidebar";
  previewPath?: string;
};

export function PageBuilderStudio({
  siteType: adminSiteType,
  mode = "standalone",
  previewPath = "/networks/admin/landing/live",
}: PageBuilderStudioProps) {
  const [draft, setDraft] = useState<CardNetworkConfig>(() => {
    const initialDraft = cloneNetwork(getInitialNetworkForSiteType(adminSiteType));
    return adminSiteType ? applySiteProfile(initialDraft, adminSiteType) : initialDraft;
  });
  const [selectedSection, setSelectedSection] = useState<SelectableEditorSectionId>("hero");
  const [tab, setTab] = useState<InspectorTab>("content");
  const [builderTab] = useState<BuilderTab>("pages");
  const [sidePanelTab, setSidePanelTab] = useState<BuilderSidePanelTab>("sections");
  const [contentLibraryTab, setContentLibraryTab] = useState<ContentLibraryTab>("text");
  const [selectedReusableBlock, setSelectedReusableBlock] = useState<ReusableBlockId>("hero-copy");
  const [customReusableBlocks, setCustomReusableBlocks] = useState<ReusableBlockOption[]>([]);
  const [selectedPage, setSelectedPage] = useState<BuilderPage>("homepage");
  const [signupEnabledSections, setSignupEnabledSections] = useState<SignupSectionId[]>(
    () => signupSectionOptions.map((section) => section.id),
  );
  const [signupSectionOrder, setSignupSectionOrder] = useState<SignupSectionId[]>(
    () => signupSectionOptions.map((section) => section.id),
  );
  const [previewSize, setPreviewSize] = useState<PreviewSize>("desktop");
  const [desktopPreviewWidth, setDesktopPreviewWidth] = useState<DesktopPreviewWidth>("1200");
  const sidebarSlot = useSyncExternalStore(
    subscribeToSidebarSlot,
    getSidebarSlotSnapshot,
    getServerSidebarSlotSnapshot,
  );
  const topbarSlot = useSyncExternalStore(
    subscribeToSidebarSlot,
    getTopbarSlotSnapshot,
    getServerSidebarSlotSnapshot,
  );
  const themeStyle = {
    "--builder-ink": draft.colors.ink,
    "--builder-surface": draft.colors.surface,
    "--builder-tint": draft.colors.tint,
    "--builder-primary": draft.colors.primary,
    "--builder-accent": draft.colors.accent,
    "--builder-secondary": draft.colors.secondary,
    "--builder-card": draft.colors.card,
    "--builder-card-glow": draft.colors.cardGlow,
  } as CSSProperties;

  const updateDraft = (patch: Partial<CardNetworkConfig>) => {
    setDraft((current) => {
      const next = { ...current, ...patch };
      const siteType = current.siteType ?? "distributor";
      const profile = {
        ...createSiteProfiles(current)[siteType],
        ...current.siteProfiles?.[siteType],
      };
      const profilePatch: Partial<NetworkSiteProfile> = {};

      if (patch.audience !== undefined) profilePatch.audience = patch.audience;
      if (patch.headline !== undefined) profilePatch.headline = patch.headline;
      if (patch.subheadline !== undefined) profilePatch.subheadline = patch.subheadline;
      if (patch.primaryCta !== undefined) profilePatch.primaryCta = patch.primaryCta;
      if (patch.secondaryCta !== undefined) profilePatch.secondaryCta = patch.secondaryCta;

      if (Object.keys(profilePatch).length === 0) {
        return next;
      }

      return {
        ...next,
        siteProfiles: {
          ...current.siteProfiles,
          [siteType]: {
            ...profile,
            ...profilePatch,
          },
        },
      };
    });
  };

  const enabledSections = draft.enabledSections ?? pageSectionOptions.map((section) => section.id);
  const sectionOrder = draft.sectionOrder ?? pageSectionOptions.map((section) => section.id);
  const activeSiteType = draft.siteType ?? "distributor";
  const visiblePageOptions = getBuilderPageOptions(activeSiteType);
  const visibleSectionOptions = selectedPage === "homepage" ? pageSectionOptions : signupSectionOptions;
  const visibleEnabledSections = selectedPage === "homepage" ? enabledSections : signupEnabledSections;
  const visibleSectionOrder = selectedPage === "homepage" ? sectionOrder : signupSectionOrder;
  const reusableBlocks = [...reusableBlockOptions, ...customReusableBlocks];

  const createReusableBlock = () => {
    const nextIndex = customReusableBlocks.length + 1;
    const block: ReusableBlockOption = {
      id: `custom-${Date.now()}`,
      label: `Content block ${nextIndex}`,
      detail: "Reusable custom content",
      type: "Custom",
      text: "",
    };

    setCustomReusableBlocks((current) => [...current, block]);
    setContentLibraryTab("text");
    setSelectedReusableBlock(block.id);
  };

  const updateCustomReusableBlock = (blockId: ReusableBlockId, patch: Partial<ReusableBlockOption>) => {
    setCustomReusableBlocks((current) =>
      current.map((block) => (block.id === blockId ? { ...block, ...patch } : block)),
    );
  };

  const handleSelectPage = (page: BuilderPage) => {
    setSelectedPage(page);
    setSelectedSection("hero");
  };

  const handleReorderSection = (draggedSectionId: EditorSectionId, targetSectionId: EditorSectionId) => {
    if (selectedPage === "signup") {
      setSignupSectionOrder((currentOrder) => {
        const draggedIndex = currentOrder.indexOf(draggedSectionId as SignupSectionId);
        const targetIndex = currentOrder.indexOf(targetSectionId as SignupSectionId);

        if (draggedIndex < 0 || targetIndex < 0 || draggedIndex === targetIndex) {
          return currentOrder;
        }

        const nextOrder = [...currentOrder];
        const [movedSection] = nextOrder.splice(draggedIndex, 1);
        nextOrder.splice(targetIndex, 0, movedSection);

        return nextOrder;
      });
      return;
    }

    setDraft((current) => {
      const currentOrder = current.sectionOrder ?? pageSectionOptions.map((section) => section.id);
      const draggedIndex = currentOrder.indexOf(draggedSectionId as PageSectionId);
      const targetIndex = currentOrder.indexOf(targetSectionId as PageSectionId);

      if (draggedIndex < 0 || targetIndex < 0 || draggedIndex === targetIndex) {
        return current;
      }

      const sectionOrder = [...currentOrder];
      const [movedSection] = sectionOrder.splice(draggedIndex, 1);
      sectionOrder.splice(targetIndex, 0, movedSection);

      return { ...current, sectionOrder };
    });
  };

  const handleToggleSection = (sectionId: EditorSectionId) => {
    if (selectedPage === "signup") {
      setSignupEnabledSections((currentEnabled) =>
        currentEnabled.includes(sectionId as SignupSectionId)
          ? currentEnabled.filter((id) => id !== sectionId)
          : [...currentEnabled, sectionId as SignupSectionId],
      );
      return;
    }

    setDraft((current) => {
      const currentEnabled = current.enabledSections ?? pageSectionOptions.map((section) => section.id);
      const pageSectionId = sectionId as PageSectionId;
      const enabled = currentEnabled.includes(pageSectionId)
        ? currentEnabled.filter((id) => id !== pageSectionId)
        : [...currentEnabled, pageSectionId];
      return { ...current, enabledSections: enabled };
    });
  };

  const handleSiteTypeChange = (siteType: NetworkSiteType) => {
    setDraft((current) => {
      const siteProfiles = {
        ...createSiteProfiles(current),
        ...current.siteProfiles,
      };
      const profile = siteProfiles[siteType];

      return {
        ...current,
        siteType,
        siteProfiles,
        audience: profile.audience,
        headline: profile.headline,
        subheadline: profile.subheadline,
        primaryCta: profile.primaryCta,
        secondaryCta: profile.secondaryCta,
      };
    });
    setSelectedSection("hero");
    setSelectedPage("homepage");
  };

  const sectionRail =
    builderTab === "pages" ? (
      <SectionRail
        placement={mode === "adminSidebar" ? "adminSidebar" : "builder"}
        siteType={activeSiteType}
        pageOptions={visiblePageOptions}
        onSiteTypeChange={adminSiteType ? undefined : handleSiteTypeChange}
        selectedPage={selectedPage}
        onSelectPage={handleSelectPage}
        enabledSections={visibleEnabledSections}
        sectionOptions={visibleSectionOptions}
        sectionOrder={visibleSectionOrder}
        selectedSection={selectedSection}
        onSelectSection={setSelectedSection}
        onReorderSection={handleReorderSection}
        onToggleSection={handleToggleSection}
      />
    ) : null;

  const topBar = (
    <EditorActions
      desktopPreviewWidth={desktopPreviewWidth}
      draft={draft}
      onDesktopPreviewWidthChange={setDesktopPreviewWidth}
      onPreviewSizeChange={setPreviewSize}
      previewSize={previewSize}
      previewPath={previewPath}
      selectedPage={selectedPage}
    />
  );

  const adminSidePanel = (
    <BuilderSidePanel
      activeTab={sidePanelTab}
      draft={draft}
      enabledSections={visibleEnabledSections}
      onChange={updateDraft}
      onSelectPage={handleSelectPage}
      onSelectSection={setSelectedSection}
      onReorderSection={handleReorderSection}
      onSiteTypeChange={adminSiteType ? undefined : handleSiteTypeChange}
      onTabChange={setSidePanelTab}
      onToggleSection={handleToggleSection}
      pageOptions={visiblePageOptions}
      sectionOptions={visibleSectionOptions}
      sectionOrder={visibleSectionOrder}
      selectedPage={selectedPage}
      selectedSection={selectedSection}
      siteType={activeSiteType}
    />
  );

  const inspectorPanel =
    builderTab === "pages" ? (
      <Inspector
        draft={draft}
        selectedSection={isPageSectionId(selectedSection) ? selectedSection : "hero"}
        tab={tab}
        onTabChange={setTab}
        onChange={updateDraft}
      />
    ) : builderTab === "content" ? (
      <ReusableContentInspector
        activeTab={contentLibraryTab}
        blocks={reusableBlocks}
        draft={draft}
        selectedBlock={selectedReusableBlock}
        onCreateBlock={createReusableBlock}
        onChange={updateDraft}
        onCustomBlockChange={updateCustomReusableBlock}
        onSelectBlock={setSelectedReusableBlock}
      />
    ) : (
      <ReusableContentInspector
        activeTab={contentLibraryTab}
        blocks={reusableBlocks}
        draft={draft}
        selectedBlock={selectedReusableBlock}
        onCreateBlock={createReusableBlock}
        onChange={updateDraft}
        onCustomBlockChange={updateCustomReusableBlock}
        onSelectBlock={setSelectedReusableBlock}
      />
    );

  return (
    <>
      {mode === "adminSidebar" && sidebarSlot ? createPortal(adminSidePanel, sidebarSlot) : null}
      {mode === "adminSidebar" && topbarSlot ? createPortal(topBar, topbarSlot) : null}
      <main
        className={cn(
          "bg-[#f4f4f1] text-[#20201d]",
          mode === "standalone"
            ? "min-h-screen"
            : "overflow-hidden rounded-lg border border-zinc-200 shadow-sm shadow-zinc-200/70",
        )}
        style={themeStyle}
      >
      {mode === "adminSidebar" ? null : topBar}

      <div
        className={cn(
          "grid grid-cols-1 overflow-hidden lg:grid-cols-[292px_1fr_380px]",
          mode === "standalone" ? "h-[calc(100vh-72px)]" : "h-[calc(100vh-160px)] min-h-[720px]",
          mode === "adminSidebar" && builderTab === "pages" ? "lg:grid-cols-[minmax(0,1fr)]" : "",
          mode === "adminSidebar" && builderTab === "content" ? "lg:grid-cols-[292px_minmax(0,1fr)]" : "",
        )}
      >
        {builderTab === "pages" ? (
          <>
            {mode === "adminSidebar" ? null : sectionRail}

            <PreviewCanvas
              draft={draft}
              enabledSignupSections={signupEnabledSections}
              desktopPreviewWidth={desktopPreviewWidth}
              onSelectSection={setSelectedSection}
              selectedPage={selectedPage}
              previewSize={previewSize}
              signupSectionOrder={signupSectionOrder}
              selectedSection={selectedSection}
            />

            {mode === "adminSidebar" ? null : inspectorPanel}
          </>
        ) : null}

        {builderTab === "content" ? (
          <>
            <ContentRail
              activeTab={contentLibraryTab}
              blocks={reusableBlocks}
              selectedBlock={selectedReusableBlock}
              onCreateBlock={createReusableBlock}
              onTabChange={setContentLibraryTab}
              onSelectBlock={setSelectedReusableBlock}
            />
            <ContentLibraryCanvas
              activeTab={contentLibraryTab}
              blocks={reusableBlocks}
              draft={draft}
              selectedBlock={selectedReusableBlock}
              onChange={updateDraft}
              onCustomBlockChange={updateCustomReusableBlock}
            />
            {mode === "adminSidebar" ? null : inspectorPanel}
          </>
        ) : null}

      </div>
      </main>
    </>
  );
}

export function PageBuilderCardDesigner({
  allowLocalImageUploads = true,
  initialDraft,
  onDraftChange,
}: {
  allowLocalImageUploads?: boolean;
  initialDraft?: CardNetworkConfig;
  onDraftChange?: (draft: CardNetworkConfig) => void;
}) {
  const [draft, setDraft] = useState<CardNetworkConfig>(() => cloneNetwork(initialDraft ?? networks[0]));

  const themeStyle = {
    "--builder-ink": draft.colors.ink,
    "--builder-surface": draft.colors.surface,
    "--builder-tint": draft.colors.tint,
    "--builder-primary": draft.colors.primary,
    "--builder-accent": draft.colors.accent,
    "--builder-secondary": draft.colors.secondary,
    "--builder-card": draft.colors.card,
    "--builder-card-glow": draft.colors.cardGlow,
  } as CSSProperties;

  const updateDraft = (patch: Partial<CardNetworkConfig>) => {
    setDraft((current) => {
      const next = { ...current, ...patch };
      onDraftChange?.(next);
      return next;
    });
  };

  return (
    <main
      className="overflow-hidden rounded-lg border border-zinc-200 bg-[#f4f4f1] text-[#20201d] shadow-sm shadow-zinc-200/70"
      style={themeStyle}
    >
      <div className="grid min-h-[720px] grid-cols-1 overflow-hidden lg:grid-cols-[292px_minmax(0,1fr)_360px]">
        <CardDesignRail
          allowLocalImageUploads={allowLocalImageUploads}
          draft={draft}
          onChange={updateDraft}
        />
        <CardDesignCanvas draft={draft} />
        <CardDesignInspector draft={draft} onChange={updateDraft} />
      </div>
    </main>
  );
}

function EditorActions({
  desktopPreviewWidth,
  draft,
  onDesktopPreviewWidthChange,
  onPreviewSizeChange,
  previewSize,
  previewPath,
  selectedPage,
}: {
  desktopPreviewWidth: DesktopPreviewWidth;
  draft: CardNetworkConfig;
  onDesktopPreviewWidthChange: (width: DesktopPreviewWidth) => void;
  onPreviewSizeChange: (size: PreviewSize) => void;
  previewSize: PreviewSize;
  previewPath: string;
  selectedPage: BuilderPage;
}) {
  const openPreview = () => {
    window.localStorage.setItem(previewStorageKey, JSON.stringify({ draft, selectedPage }));
    window.open(previewPath, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="flex items-center gap-2">
      <PreviewViewportControls
        desktopPreviewWidth={desktopPreviewWidth}
        onDesktopPreviewWidthChange={onDesktopPreviewWidthChange}
        onPreviewSizeChange={onPreviewSizeChange}
        previewSize={previewSize}
      />
      <Button
        className="border-black/10 bg-white text-black hover:bg-[#f6f6f3] hover:text-black"
        onClick={openPreview}
        type="button"
        variant="outline"
      >
        <Eye />
        Preview
      </Button>
      <Button className="bg-zinc-950 text-white hover:bg-zinc-800">
        <Save />
        Publish
      </Button>
    </div>
  );
}

function PreviewViewportControls({
  desktopPreviewWidth,
  onDesktopPreviewWidthChange,
  onPreviewSizeChange,
  previewSize,
}: {
  desktopPreviewWidth: DesktopPreviewWidth;
  onDesktopPreviewWidthChange: (width: DesktopPreviewWidth) => void;
  onPreviewSizeChange: (size: PreviewSize) => void;
  previewSize: PreviewSize;
}) {
  const handlePreviewSelectChange = (value: string) => {
    onDesktopPreviewWidthChange(value as DesktopPreviewWidth);
    onPreviewSizeChange("desktop");
  };

  return (
    <div className="flex items-center gap-2">
      <div className="inline-flex rounded-md border border-black/10 bg-white p-1 shadow-sm">
        <button
          aria-label="Desktop preview"
          className={cn("grid size-8 place-items-center rounded-md", previewSize === "desktop" ? "bg-white shadow-sm" : "text-black/45")}
          onClick={() => onPreviewSizeChange("desktop")}
          type="button"
        >
          <Monitor className="size-4" />
        </button>
        <button
          aria-label="Mobile preview"
          className={cn("grid size-8 place-items-center rounded-md", previewSize === "mobile" ? "bg-white shadow-sm" : "text-black/45")}
          onClick={() => onPreviewSizeChange("mobile")}
          type="button"
        >
          <Smartphone className="size-4" />
        </button>
      </div>
      <div className="w-[220px]">
        <Select value={desktopPreviewWidth} onValueChange={handlePreviewSelectChange}>
          <SelectTrigger
            aria-label="Preview size"
            className="h-10 w-full border-black/10 px-3 text-sm font-bold text-black/70 opacity-100 shadow-sm data-[placeholder]:text-black/70"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent
            align="end"
            className="z-[100] min-w-[220px] border-black/10 bg-white text-black opacity-100 shadow-xl backdrop-blur-none"
          >
            {desktopPreviewWidthOptions.map((option) => (
              <SelectItem
                className="font-semibold text-black focus:bg-[#2a2927] focus:text-white data-[highlighted]:bg-[#2a2927] data-[highlighted]:text-white"
                key={option.id}
                value={option.id}
              >
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

function BuilderSidePanel({
  activeTab,
  draft,
  enabledSections,
  onChange,
  onSelectPage,
  onSelectSection,
  onReorderSection,
  onSiteTypeChange,
  onTabChange,
  onToggleSection,
  pageOptions,
  sectionOptions,
  sectionOrder,
  selectedPage,
  selectedSection,
  siteType,
}: {
  activeTab: BuilderSidePanelTab;
  draft: CardNetworkConfig;
  enabledSections: EditorSectionId[];
  onChange: (patch: Partial<CardNetworkConfig>) => void;
  onSelectPage: (page: BuilderPage) => void;
  onSelectSection: (section: SelectableEditorSectionId) => void;
  onReorderSection: (draggedSection: EditorSectionId, targetSection: EditorSectionId) => void;
  onSiteTypeChange?: (siteType: NetworkSiteType) => void;
  onTabChange: (tab: BuilderSidePanelTab) => void;
  onToggleSection: (section: EditorSectionId) => void;
  pageOptions: { id: BuilderPage; label: string }[];
  sectionOptions: EditorSectionOption[];
  sectionOrder: EditorSectionId[];
  selectedPage: BuilderPage;
  selectedSection: SelectableEditorSectionId;
  siteType: NetworkSiteType;
}) {
  return (
    <aside className="theme-scrollbar h-full overflow-y-auto bg-white">
      <div className="space-y-3 border-b border-black/10 p-4">
        {onSiteTypeChange ? (
          <Select value={siteType} onValueChange={(value) => onSiteTypeChange(value as NetworkSiteType)}>
            <SelectTrigger
              aria-label="Switch site type"
              className="h-10 w-full border-black/10 bg-white px-3 font-semibold text-black shadow-none hover:bg-[#efefeb]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="start" className="min-w-[260px] border-black/10 bg-white text-black">
              <SelectItem
                value="partner"
                className="font-semibold text-black focus:bg-[#2a2927] focus:text-white data-[highlighted]:bg-[#2a2927] data-[highlighted]:text-white"
              >
                Partner site
              </SelectItem>
              <SelectItem
                value="distributor"
                className="font-semibold text-black focus:bg-[#2a2927] focus:text-white data-[highlighted]:bg-[#2a2927] data-[highlighted]:text-white"
              >
                Distributor site
              </SelectItem>
            </SelectContent>
          </Select>
        ) : null}

        <Select value={selectedPage} onValueChange={(value) => onSelectPage(value as BuilderPage)}>
          <SelectTrigger
            aria-label="Switch page"
            className="h-10 w-full border-black/10 bg-[#f6f6f3] px-3 font-semibold text-black shadow-none hover:bg-[#efefeb]"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="start" className="min-w-[260px] border-black/10 bg-white text-black">
            {pageOptions.map((page) => (
              <SelectItem
                key={page.id}
                value={page.id}
                className="font-semibold text-black focus:bg-[#2a2927] focus:text-white data-[highlighted]:bg-[#2a2927] data-[highlighted]:text-white"
              >
                {page.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="grid grid-cols-3 rounded-md border border-black/10 bg-[#f6f6f3] p-1">
          {(["sections", "content", "theme"] as BuilderSidePanelTab[]).map((item) => (
            <button
              key={item}
              className={cn(
                "h-8 rounded-md text-xs font-bold capitalize",
                activeTab === item ? "bg-white text-black shadow-sm" : "text-black/45 hover:text-black",
              )}
              onClick={() => onTabChange(item)}
              type="button"
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "sections" ? (
        <SectionRail
          enabledSections={enabledSections}
          onReorderSection={onReorderSection}
          onSelectPage={onSelectPage}
          onSelectSection={onSelectSection}
          onSiteTypeChange={onSiteTypeChange}
          onToggleSection={onToggleSection}
          pageOptions={pageOptions}
          placement="adminSidebar"
          sectionOptions={sectionOptions}
          sectionOrder={sectionOrder}
          selectedPage={selectedPage}
          selectedSection={selectedSection}
          showPageControls={false}
          siteType={siteType}
        />
      ) : null}

      {activeTab === "content" ? (
        <div className="space-y-8 p-4">
          <ContentInspector
            draft={draft}
            selectedSection={isPageSectionId(selectedSection) ? selectedSection : "hero"}
            onChange={onChange}
          />
          <div className="border-t border-black/10 pt-6">
            <ModulesInspector draft={draft} onChange={onChange} />
          </div>
        </div>
      ) : null}

      {activeTab === "theme" ? (
        <div className="p-4">
          <ThemeInspector draft={draft} onChange={onChange} />
        </div>
      ) : null}
    </aside>
  );
}

function SectionRail({
  placement = "builder",
  showPageControls = true,
  siteType,
  pageOptions,
  onSiteTypeChange,
  selectedPage,
  onSelectPage,
  enabledSections,
  sectionOptions,
  sectionOrder,
  selectedSection,
  onSelectSection,
  onReorderSection,
  onToggleSection,
}: {
  placement?: "builder" | "adminSidebar";
  showPageControls?: boolean;
  siteType: NetworkSiteType;
  pageOptions: { id: BuilderPage; label: string }[];
  onSiteTypeChange?: (siteType: NetworkSiteType) => void;
  selectedPage: BuilderPage;
  onSelectPage: (page: BuilderPage) => void;
  enabledSections: EditorSectionId[];
  sectionOptions: EditorSectionOption[];
  sectionOrder: EditorSectionId[];
  selectedSection: SelectableEditorSectionId;
  onSelectSection: (section: SelectableEditorSectionId) => void;
  onReorderSection: (draggedSection: EditorSectionId, targetSection: EditorSectionId) => void;
  onToggleSection: (section: EditorSectionId) => void;
}) {
  const [draggingSection, setDraggingSection] = useState<EditorSectionId | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const rowRefs = useRef(new Map<SelectableEditorSectionId, HTMLElement>());
  const orderedSections = sectionOrder
    .map((sectionId) => sectionOptions.find((section) => section.id === sectionId))
    .filter((section): section is EditorSectionOption => Boolean(section));

  useEffect(() => {
    if (dragState) return;

    const row = rowRefs.current.get(selectedSection);
    row?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }, [dragState, selectedSection, selectedPage]);

  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (event: PointerEvent) => {
      event.preventDefault();
      setDragState((current) => (current ? { ...current, pointerY: event.clientY } : null));

      for (const section of orderedSections) {
        if (section.id === dragState.id) continue;

        const row = rowRefs.current.get(section.id);
        if (!row) continue;

        const rect = row.getBoundingClientRect();
        if (event.clientY >= rect.top && event.clientY <= rect.bottom) {
          onReorderSection(dragState.id, section.id);
          break;
        }
      }
    };

    const handlePointerUp = () => {
      setDraggingSection(null);
      setDragState(null);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    document.body.style.cursor = "grabbing";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", handlePointerMove, { passive: false });
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [dragState, onReorderSection, orderedSections]);

  return (
    <aside
      className={cn(
        "theme-scrollbar hidden overflow-y-auto bg-white lg:block",
        placement === "builder" ? "border-r border-black/10" : "h-full",
      )}
    >
      {showPageControls ? <div className="space-y-3 border-b border-black/10 p-4">
        {onSiteTypeChange ? (
          <Select value={siteType} onValueChange={(value) => onSiteTypeChange(value as NetworkSiteType)}>
            <SelectTrigger
              aria-label="Switch site type"
              className="h-10 w-full border-black/10 bg-white px-3 font-semibold text-black shadow-none hover:bg-[#efefeb]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="start" className="min-w-[260px] border-black/10 bg-white text-black">
              <SelectItem
                value="partner"
                className="font-semibold text-black focus:bg-[#2a2927] focus:text-white data-[highlighted]:bg-[#2a2927] data-[highlighted]:text-white"
              >
                Partner site
              </SelectItem>
              <SelectItem
                value="distributor"
                className="font-semibold text-black focus:bg-[#2a2927] focus:text-white data-[highlighted]:bg-[#2a2927] data-[highlighted]:text-white"
              >
                Distributor site
              </SelectItem>
            </SelectContent>
          </Select>
        ) : null}

        <Select value={selectedPage} onValueChange={(value) => onSelectPage(value as BuilderPage)}>
          <SelectTrigger
            aria-label="Switch page"
            className="h-10 w-full border-black/10 bg-[#f6f6f3] px-3 font-semibold text-black shadow-none hover:bg-[#efefeb]"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="start" className="min-w-[260px] border-black/10 bg-white text-black">
            {pageOptions.map((page) => (
              <SelectItem
                key={page.id}
                value={page.id}
                className="font-semibold text-black focus:bg-[#2a2927] focus:text-white data-[highlighted]:bg-[#2a2927] data-[highlighted]:text-white"
              >
                {page.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div> : null}

      <div className="space-y-2 p-3">
        <button
          className={cn(
            "flex w-full items-center gap-3 rounded-md border p-3 text-left transition",
            selectedSection === "hero" ? "border-[var(--builder-primary)] bg-[var(--builder-primary)]/10" : "border-black/10 hover:bg-black/5",
          )}
          onClick={() => onSelectSection("hero")}
          ref={(node) => {
            if (node) {
              rowRefs.current.set("hero", node);
            } else {
              rowRefs.current.delete("hero");
            }
          }}
          type="button"
        >
          <GripVertical className="size-4 text-black/25" />
          <span>
            <span className="block text-sm font-semibold">Hero</span>
            <span className="block text-xs text-black/45">Always visible</span>
          </span>
        </button>

        {orderedSections.map((section, index) => {
          const enabled = enabledSections.includes(section.id);
          const isDragging = dragState?.id === section.id;
          const dragStyle = isDragging
            ? {
                left: dragState.rect.left,
                top: dragState.pointerY - dragState.offsetY,
                width: dragState.rect.width,
              }
            : undefined;

          return (
            <div
              key={section.id}
              className={cn(isDragging ? "rounded-md border border-dashed border-black/20 bg-black/5" : "")}
              ref={(node) => {
                if (node) {
                  rowRefs.current.set(section.id, node);
                } else {
                  rowRefs.current.delete(section.id);
                }
              }}
              style={isDragging ? { height: dragState.rect.height } : undefined}
            >
              <div
                className={cn(
                  "rounded-md border p-3 transition",
                  selectedSection === section.id ? "border-[var(--builder-primary)] bg-[var(--builder-primary)]/10" : "border-black/10 bg-white",
                  draggingSection && draggingSection !== section.id ? "shadow-sm" : "",
                  isDragging ? "fixed z-50 rotate-[1deg] scale-[1.02] cursor-grabbing bg-white opacity-95 shadow-2xl ring-2 ring-[var(--builder-primary)]/30" : "",
                  !enabled ? "opacity-55" : "",
                )}
                style={dragStyle}
              >
              <div className="flex items-center gap-3">
                <button
                  aria-label={`Drag ${section.label}`}
                  className="grid size-7 shrink-0 cursor-grab place-items-center rounded-md text-black/30 active:cursor-grabbing"
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    const row = rowRefs.current.get(section.id);
                    if (!row) return;

                    const rect = row.getBoundingClientRect();
                    setDraggingSection(section.id);
                    setDragState({
                      id: section.id,
                      pointerY: event.clientY,
                      offsetY: event.clientY - rect.top,
                      rect,
                    });
                  }}
                  type="button"
                >
                  <GripVertical className="size-4" />
                </button>
                <button
                  className="min-w-0 flex-1 text-left"
                  onClick={() => onSelectSection(section.id)}
                  type="button"
                >
                  <span className="block truncate text-sm font-semibold">{section.label}</span>
                  <span className="block text-xs text-black/45">
                    {enabled ? "Visible" : "Hidden"} · Position {index + 1}
                  </span>
                </button>
                <button
                  aria-label={enabled ? `Hide ${section.label}` : `Show ${section.label}`}
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-md border border-black/10",
                    enabled ? "text-[var(--builder-primary)]" : "text-black/35",
                  )}
                  onClick={() => onToggleSection(section.id)}
                  type="button"
                >
                  {enabled ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                </button>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-black/45">
                  Drag handle to reorder
                </span>
              </div>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}

function ContentRail({
  activeTab,
  blocks,
  selectedBlock,
  onCreateBlock,
  onTabChange,
  onSelectBlock,
}: {
  activeTab: ContentLibraryTab;
  blocks: ReusableBlockOption[];
  selectedBlock: ReusableBlockId;
  onCreateBlock: () => void;
  onTabChange: (tab: ContentLibraryTab) => void;
  onSelectBlock: (block: ReusableBlockId) => void;
}) {
  const assetItems = [
    { icon: ImageIcon, label: "Logo assets", detail: "Brand mark and uploaded logo" },
    { icon: CreditCard, label: "Card artwork", detail: "Background image and card styling" },
    { icon: Palette, label: "Brand theme", detail: "Reusable colors and visual tokens" },
  ];

  return (
    <aside className="theme-scrollbar hidden overflow-y-auto border-r border-black/10 bg-white lg:block">
      <div className="border-b border-black/10 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <FileText className="size-4 text-[var(--builder-primary)]" />
          Content library
        </div>
        <p className="mt-2 text-sm leading-6 text-black/55">
          Build reusable content blocks that can be dropped into page sections.
        </p>
        <div className="mt-4 grid grid-cols-2 rounded-md border border-black/10 bg-[#f6f6f3] p-1">
          {(["text", "assets"] as ContentLibraryTab[]).map((item) => (
            <button
              className={cn(
                "h-8 rounded-md text-xs font-bold capitalize transition",
                activeTab === item ? "bg-white text-black shadow-sm" : "text-black/45 hover:text-black",
              )}
              key={item}
              onClick={() => onTabChange(item)}
              type="button"
            >
              {item}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-2 p-3">
        {activeTab === "text" ? (
          <>
            <Button className="mb-3 w-full" onClick={onCreateBlock} type="button" variant="outline">
              <Plus />
              New block
            </Button>
            {blocks.map((block) => {
              const Icon = block.type === "Copy" ? Type : block.type === "Cards" ? CreditCard : Blocks;
              return (
                <button
                  key={block.id}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-md border p-3 text-left transition",
                    selectedBlock === block.id
                      ? "border-[var(--builder-primary)] bg-[var(--builder-primary)]/10"
                      : "border-black/10 hover:bg-black/5",
                  )}
                  onClick={() => onSelectBlock(block.id)}
                  type="button"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-md bg-[#f6f6f3] text-black/55">
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{block.label}</span>
                    <span className="block text-xs text-black/45">{block.detail}</span>
                  </span>
                </button>
              );
            })}
          </>
        ) : (
          assetItems.map((asset) => {
            const Icon = asset.icon;
            return (
              <button
                className="flex w-full items-center gap-3 rounded-md border border-black/10 p-3 text-left transition hover:bg-black/5"
                key={asset.label}
                type="button"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-md bg-[#f6f6f3] text-black/55">
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{asset.label}</span>
                  <span className="block text-xs text-black/45">{asset.detail}</span>
                </span>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}

function ContentLibraryCanvas({
  activeTab,
  blocks,
  draft,
  selectedBlock,
  onChange,
  onCustomBlockChange,
}: {
  activeTab: ContentLibraryTab;
  blocks: ReusableBlockOption[];
  draft: CardNetworkConfig;
  selectedBlock: ReusableBlockId;
  onChange: (patch: Partial<CardNetworkConfig>) => void;
  onCustomBlockChange: (blockId: ReusableBlockId, patch: Partial<ReusableBlockOption>) => void;
}) {
  const activeBlock = blocks.find((block) => block.id === selectedBlock) ?? blocks[0];
  const blockText = getReusableBlockText(draft, activeBlock);

  if (activeTab === "assets") {
    return <AssetLibraryCanvas draft={draft} />;
  }

  return (
    <section className="theme-scrollbar overflow-auto bg-[#dfdfda] p-5">
      <div className="mx-auto max-w-4xl">
        <div className="mb-5">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-black/45">Reusable content</p>
          <h1 className="mt-1 text-xl font-semibold">{activeBlock.label}</h1>
          <p className="mt-1 text-sm text-black/55">{activeBlock.detail}</p>
        </div>

        <div className="rounded-md border border-black/10 bg-white shadow-sm">
          <ReusableLexicalEditor
            key={selectedBlock}
            initialText={blockText}
            onTextChange={(text) => {
              if (activeBlock.id.startsWith("custom-")) {
                onCustomBlockChange(activeBlock.id, { text });
                return;
              }

              onChange(getReusableBlockPatch(draft, activeBlock.id, text));
            }}
          />
          {selectedBlock === "offer-cards" ? (
            <p className="border-t border-black/10 px-5 py-3 text-xs font-medium text-black/45">
              Each offer uses three lines: title, description, value. Separate offers with a blank line.
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function AssetLibraryCanvas({ draft }: { draft: CardNetworkConfig }) {
  const assets = [
    {
      icon: ImageIcon,
      label: "Logo assets",
      detail: draft.logoImage ? "Uploaded logo image" : `Text mark: ${draft.logoMark || draft.name.slice(0, 1)}`,
    },
    {
      icon: CreditCard,
      label: "Card artwork",
      detail: draft.cardBackgroundImage ? "Uploaded card background" : "Gradient background",
    },
    {
      icon: Palette,
      label: "Brand colors",
      detail: `${draft.colors.primary} primary, ${draft.colors.secondary} secondary`,
    },
  ];

  return (
    <section className="theme-scrollbar overflow-auto bg-[#dfdfda] p-5">
      <div className="mx-auto max-w-4xl">
        <div className="mb-5">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-black/45">Reusable assets</p>
          <h1 className="mt-1 text-xl font-semibold">{draft.name} assets</h1>
          <p className="mt-1 text-sm text-black/55">Manage reusable brand visuals separately from text blocks.</p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {assets.map((asset) => {
            const Icon = asset.icon;
            return (
              <div className="rounded-md border border-black/10 bg-white p-5 shadow-sm" key={asset.label}>
                <span className="grid size-11 place-items-center rounded-md bg-[#f6f6f3] text-[var(--builder-primary)]">
                  <Icon className="size-5" />
                </span>
                <h2 className="mt-4 text-base font-semibold">{asset.label}</h2>
                <p className="mt-2 text-sm leading-6 text-black/55">{asset.detail}</p>
              </div>
            );
          })}
        </div>

        <div className="mt-4 rounded-md border border-black/10 bg-white p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--builder-primary)]">Asset colors</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(draft.colors).slice(0, 8).map(([name, value]) => (
              <div className="rounded-md border border-black/10 p-3" key={name}>
                <div className="h-10 rounded-md border border-black/10" style={{ background: value }} />
                <p className="mt-3 truncate text-xs font-bold uppercase tracking-[0.12em] text-black/45">{name}</p>
                <p className="mt-1 truncate text-sm font-semibold">{value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function getReusableBlockText(draft: CardNetworkConfig, selectedBlock: ReusableBlockOption) {
  if (selectedBlock.id.startsWith("custom-")) {
    return selectedBlock.text ?? "";
  }

  if (selectedBlock.id === "hero-copy") {
    return `${draft.headline}\n\n${draft.subheadline}`;
  }

  if (selectedBlock.id === "cta-row") {
    return `${draft.primaryCta}\n${draft.secondaryCta}`;
  }

  if (selectedBlock.id === "feature-bullets") {
    return draft.features.join("\n");
  }

  if (selectedBlock.id === "admin-modules") {
    return draft.adminTools.join("\n");
  }

  if (selectedBlock.id === "member-benefits") {
    return draft.memberBenefits.join("\n");
  }

  return draft.offers.map((offer) => `${offer.title}\n${offer.description}\n${offer.value}`).join("\n\n");
}

function getReusableBlockPatch(
  draft: CardNetworkConfig,
  selectedBlock: ReusableBlockId,
  text: string,
): Partial<CardNetworkConfig> {
  if (selectedBlock === "hero-copy") {
    const [headline = "", ...bodyLines] = text.split("\n");
    return { headline, subheadline: bodyLines.join("\n").trimStart() };
  }

  if (selectedBlock === "cta-row") {
    const [primaryCta = "", secondaryCta = ""] = text.split("\n");
    return { primaryCta, secondaryCta };
  }

  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);

  if (selectedBlock === "feature-bullets") {
    return { features: lines };
  }

  if (selectedBlock === "admin-modules") {
    return { adminTools: lines };
  }

  if (selectedBlock === "member-benefits") {
    return { memberBenefits: lines };
  }

  const offerGroups = text
    .split(/\n{2,}/)
    .map((group) => group.split("\n").map((line) => line.trim()).filter(Boolean))
    .filter((group) => group.length > 0);

  return {
    offers: offerGroups.map((group, index) => ({
      title: group[0] ?? draft.offers[index]?.title ?? "New offer",
      description: group[1] ?? draft.offers[index]?.description ?? "",
      value: group[2] ?? draft.offers[index]?.value ?? "",
    })),
  };
}

function ReusableLexicalEditor({
  initialText,
  onTextChange,
}: {
  initialText: string;
  onTextChange: (text: string) => void;
}) {
  const initialConfig = {
    namespace: "ReusableContentBlockEditor",
    editorState: () => {
      const root = $getRoot();
      root.clear();

      const lines = initialText.length > 0 ? initialText.split("\n") : [""];
      lines.forEach((line) => {
        const paragraph = $createParagraphNode();
        if (line) {
          paragraph.append($createTextNode(line));
        }
        root.append(paragraph);
      });
    },
    onError(error: Error) {
      throw error;
    },
    theme: {
      paragraph: "mb-3 last:mb-0",
    },
  };

  return (
    <LexicalComposer initialConfig={initialConfig}>
      <LexicalFormattingToolbar />
      <div className="relative min-h-[520px] p-8">
        <RichTextPlugin
          contentEditable={
            <ContentEditable className="min-h-[460px] outline-none text-xl leading-9 text-black" />
          }
          ErrorBoundary={LexicalErrorBoundary}
          placeholder={
            <div className="pointer-events-none absolute left-8 top-8 text-xl leading-9 text-black/30">
              Write reusable content here...
            </div>
          }
        />
        <HistoryPlugin />
        <OnChangePlugin
          onChange={(editorState: EditorState) => {
            editorState.read(() => {
              onTextChange($getRoot().getTextContent());
            });
          }}
        />
      </div>
    </LexicalComposer>
  );
}

function LexicalFormattingToolbar() {
  const [editor] = useLexicalComposerContext();
  const controls = [
    {
      label: "Undo",
      icon: Undo2,
      onClick: () => editor.dispatchCommand(UNDO_COMMAND, undefined),
    },
    {
      label: "Redo",
      icon: Redo2,
      onClick: () => editor.dispatchCommand(REDO_COMMAND, undefined),
    },
    {
      label: "Bold",
      icon: Bold,
      onClick: () => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "bold"),
    },
    {
      label: "Italic",
      icon: Italic,
      onClick: () => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "italic"),
    },
    {
      label: "Underline",
      icon: Underline,
      onClick: () => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "underline"),
    },
    {
      label: "Strikethrough",
      icon: Strikethrough,
      onClick: () => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "strikethrough"),
    },
    {
      label: "Code",
      icon: Code2,
      onClick: () => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "code"),
    },
  ];

  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-black/10 bg-[#fbfbf9] px-4 py-2">
      {controls.map((control, index) => {
        const Icon = control.icon;
        return (
          <button
            aria-label={control.label}
            className={cn(
              "grid size-9 place-items-center rounded-md text-black/55 transition hover:bg-white hover:text-black hover:shadow-sm",
              index === 2 ? "ml-2" : "",
            )}
            key={control.label}
            onClick={control.onClick}
            type="button"
          >
            <Icon className="size-4" />
          </button>
        );
      })}
    </div>
  );
}

function ReusableContentInspector({
  activeTab,
  blocks,
  draft,
  selectedBlock,
  onCreateBlock,
  onChange,
  onCustomBlockChange,
  onSelectBlock,
}: {
  activeTab: ContentLibraryTab;
  blocks: ReusableBlockOption[];
  draft: CardNetworkConfig;
  selectedBlock: ReusableBlockId;
  onCreateBlock: () => void;
  onChange: (patch: Partial<CardNetworkConfig>) => void;
  onCustomBlockChange: (blockId: ReusableBlockId, patch: Partial<ReusableBlockOption>) => void;
  onSelectBlock: (block: ReusableBlockId) => void;
}) {
  const activeBlock = blocks.find((block) => block.id === selectedBlock) ?? blocks[0];

  if (activeTab === "assets") {
    return (
      <aside className="theme-scrollbar hidden overflow-y-auto border-l border-black/10 bg-white lg:block">
        <div className="border-b border-black/10 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ImageIcon className="size-4 text-[var(--builder-primary)]" />
            Asset settings
          </div>
        </div>
        <div className="space-y-5 p-4">
          <InspectorTitle title="Reusable assets" />
          <div className="rounded-md border border-black/10 bg-[#f6f6f3] p-4">
            <p className="text-sm font-semibold">Logo</p>
            <p className="mt-2 text-sm leading-6 text-black/55">
              {draft.logoImage ? "Uploaded logo image is active." : `Using text mark ${draft.logoMark || draft.name.slice(0, 1)}.`}
            </p>
          </div>
          <div className="rounded-md border border-black/10 bg-[#f6f6f3] p-4">
            <p className="text-sm font-semibold">Card background</p>
            <p className="mt-2 text-sm leading-6 text-black/55">
              {draft.cardBackgroundImage ? "Uploaded background image is active." : "Using generated gradient artwork."}
            </p>
          </div>
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-black/45">Core colors</p>
            <div className="grid grid-cols-2 gap-2">
              {(["primary", "secondary", "accent", "card"] as const).map((key) => (
                <div className="rounded-md border border-black/10 p-2" key={key}>
                  <div className="h-8 rounded-md border border-black/10" style={{ background: draft.colors[key] }} />
                  <p className="mt-2 truncate text-xs font-semibold text-black/55">{key}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside className="theme-scrollbar hidden h-full overflow-y-auto border-l border-black/10 bg-white lg:block">
      <div className="border-b border-black/10 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Blocks className="size-4 text-[var(--builder-primary)]" />
          Content blocks
        </div>
      </div>
      <div className="space-y-4 p-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--builder-primary)]">Block library</p>
          <h2 className="mt-1 text-xl font-semibold">Reusable blocks</h2>
        </div>
        <Button className="w-full" onClick={onCreateBlock} type="button" variant="outline">
          <Plus />
          New content block
        </Button>

        <div className="space-y-2">
          {blocks.map((block) => (
            <button
              className={cn(
                "w-full rounded-md border p-3 text-left transition",
                selectedBlock === block.id
                  ? "border-[var(--builder-primary)] bg-[var(--builder-primary)]/10"
                  : "border-black/10 bg-white hover:bg-black/5",
              )}
              key={block.id}
              onClick={() => onSelectBlock(block.id)}
              type="button"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{block.label}</span>
                  <span className="mt-1 block text-xs leading-5 text-black/50">{block.detail}</span>
                </span>
                <span className="rounded-md bg-[#f6f6f3] px-2 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-black/45">
                  {block.type}
                </span>
              </div>
            </button>
          ))}
        </div>

        <div className="border-t border-black/10 pt-4">
          <InspectorTitle title={activeBlock.label} />
          <div className="mt-5 space-y-5">
            {selectedBlock.startsWith("custom-") ? (
              <>
                <TextField
                  label="Block name"
                  value={activeBlock.label}
                  onChange={(label) => onCustomBlockChange(selectedBlock, { label })}
                />
                <TextField
                  label="Description"
                  value={activeBlock.detail}
                  onChange={(detail) => onCustomBlockChange(selectedBlock, { detail })}
                />
              </>
            ) : null}

            {selectedBlock === "hero-copy" ? (
              <>
                <TextField label="Brand name" value={draft.name} onChange={(name) => onChange({ name })} />
                <TextField label="Headline" value={draft.headline} onChange={(headline) => onChange({ headline })} />
                <TextArea label="Subheadline" value={draft.subheadline} onChange={(subheadline) => onChange({ subheadline })} />
              </>
            ) : null}

            {selectedBlock === "cta-row" ? (
              <div className="grid gap-3">
                <TextField label="Primary CTA" value={draft.primaryCta} onChange={(primaryCta) => onChange({ primaryCta })} />
                <TextField label="Secondary CTA" value={draft.secondaryCta} onChange={(secondaryCta) => onChange({ secondaryCta })} />
              </div>
            ) : null}

            {selectedBlock === "feature-bullets" ? (
              <ListEditor label="Hero feature bullets" items={draft.features} onChange={(features) => onChange({ features })} />
            ) : null}

            {selectedBlock === "admin-modules" ? (
              <ListEditor label="Admin modules" items={draft.adminTools} onChange={(adminTools) => onChange({ adminTools })} />
            ) : null}

            {selectedBlock === "member-benefits" ? (
              <ListEditor label="Supporter benefits" items={draft.memberBenefits} onChange={(memberBenefits) => onChange({ memberBenefits })} />
            ) : null}

            {selectedBlock === "offer-cards" ? (
              <div className="space-y-3">
                {draft.offers.map((offer) => (
                  <div key={offer.title} className="rounded-md border border-black/10 bg-[#f6f6f3] p-3">
                    <p className="text-sm font-semibold">{offer.title}</p>
                    <p className="mt-2 text-xs leading-5 text-black/55">{offer.description}</p>
                    <p className="mt-3 text-xs font-bold uppercase tracking-[0.14em] text-[var(--builder-primary)]">{offer.value}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </aside>
  );
}

function CardDesignRail({
  allowLocalImageUploads,
  draft,
  onChange,
}: {
  allowLocalImageUploads: boolean;
  draft: CardNetworkConfig;
  onChange: (patch: Partial<CardNetworkConfig>) => void;
}) {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const backgroundInputRef = useRef<HTMLInputElement>(null);
  const swatches = [
    { card: "#7777de", glow: "#70458e" },
    { card: "#e979d0", glow: "#f2667b" },
    { card: "#56b8f2", glow: "#32d3e8" },
    { card: "#49de8c", glow: "#42ddb7" },
    { card: "#18110d", glow: "#e07b2c" },
    { card: "#1f2937", glow: "#f59e0b" },
    { card: "#0f766e", glow: "#22c55e" },
    { card: "#0ea5e9", glow: "#2563eb" },
    { card: "#f97316", glow: "#ef4444" },
    { card: "#db2777", glow: "#7c3aed" },
    { card: "#111827", glow: "#64748b" },
    { card: "#16a34a", glow: "#facc15" },
    { card: "#7f1d1d", glow: "#f87171" },
    { card: "#4338ca", glow: "#06b6d4" },
    { card: "#365314", glow: "#84cc16" },
    { card: "#0c4a6e", glow: "#38bdf8" },
  ];
  const logoOptions = Array.from(new Set([draft.logoMark || draft.name.slice(0, 1), "M", "MC", "∞", "✦", "◆", "$", "#"]));

  const handleImageUpload = (
    event: ChangeEvent<HTMLInputElement>,
    onLoad: (imageDataUrl: string) => void,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onLoad(reader.result);
      }
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  return (
    <aside className="theme-scrollbar hidden overflow-y-auto border-r border-black/10 bg-white text-black lg:block">
      <div className="border-b border-black/10 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <CreditCard className="size-4 text-[var(--builder-primary)]" />
          Card designer
        </div>
        <p className="mt-2 text-sm leading-6 text-black/55">Upload artwork and tune the supporter card preview.</p>
      </div>
      <div className="space-y-6 p-4">
        <div>
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-black/45">Logo mark</p>
          <div className="grid grid-cols-3 gap-2">
            {logoOptions.map((mark) => (
              <button
                key={mark}
                className={cn(
                  "grid h-16 place-items-center rounded-md border bg-[#f6f6f3] text-xl font-bold transition hover:border-[var(--builder-primary)] hover:bg-[var(--builder-primary)]/10",
                  !draft.logoImage && draft.logoMark === mark
                    ? "border-[var(--builder-primary)] ring-2 ring-[var(--builder-primary)]/20"
                    : "border-black/10",
                )}
                onClick={() => onChange({ logoMark: mark, logoImage: undefined })}
                type="button"
              >
                {mark}
              </button>
            ))}
            {allowLocalImageUploads ? (
              <>
                <button
                  className={cn(
                    "flex h-16 items-center justify-center gap-2 rounded-md border border-dashed text-sm font-semibold transition hover:border-[var(--builder-primary)] hover:bg-[var(--builder-primary)]/10",
                    draft.logoImage ? "border-[var(--builder-primary)] bg-[var(--builder-primary)]/10 text-[var(--builder-primary)]" : "border-black/20 text-black/65",
                  )}
                  onClick={() => logoInputRef.current?.click()}
                  type="button"
                >
                  <Upload className="size-4" />
                  Upload
                </button>
                <input
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => handleImageUpload(event, (logoImage) => onChange({ logoImage }))}
                  ref={logoInputRef}
                  type="file"
                />
              </>
            ) : null}
          </div>
        </div>
        <div>
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-black/45">Card background</p>
          <div className="grid grid-cols-2 gap-3">
            {swatches.map((swatch, index) => (
              <button
                aria-label={`Use gradient ${index + 1} card background`}
                className={cn(
                  "group overflow-hidden rounded-md border bg-white p-1.5 text-left transition hover:border-[var(--builder-primary)] hover:shadow-sm",
                  draft.colors.card === swatch.card && draft.colors.cardGlow === swatch.glow && !draft.cardBackgroundStyle && !draft.cardBackgroundImage
                    ? "border-[var(--builder-primary)] ring-2 ring-[var(--builder-primary)]/20"
                    : "border-black/10",
                )}
                key={`${swatch.card}-${swatch.glow}`}
                onClick={() =>
                  onChange({
                    colors: { ...draft.colors, card: swatch.card, cardGlow: swatch.glow },
                    cardBackgroundImage: undefined,
                    cardBackgroundStyle: undefined,
                  })
                }
                type="button"
              >
                <span
                  className="relative block aspect-[1.62/1] overflow-hidden rounded-sm border border-black/10"
                  style={{ background: `linear-gradient(135deg, ${swatch.card}, ${swatch.glow})` }}
                >
                  <span className="absolute left-3 top-3 h-3 w-5 rounded-sm bg-[#f6c24a]" />
                  <span className="absolute bottom-3 left-3 h-1.5 w-20 rounded bg-white/80" />
                </span>
                <span className="mt-2 block truncate text-xs font-semibold text-black/65">Gradient {index + 1}</span>
              </button>
            ))}
            {cardBackgroundPresets.map((preset) => (
              <button
                aria-label={`Use ${preset.label} card design`}
                className={cn(
                  "group overflow-hidden rounded-md border bg-white p-1.5 text-left transition hover:border-[var(--builder-primary)] hover:shadow-sm",
                  draft.cardBackgroundStyle === preset.id && !draft.cardBackgroundImage
                    ? "border-[var(--builder-primary)] ring-2 ring-[var(--builder-primary)]/20"
                    : "border-black/10",
                )}
                key={preset.id}
                onClick={() =>
                  onChange({
                    colors: { ...draft.colors, card: preset.card, cardGlow: preset.cardGlow },
                    cardBackgroundImage: undefined,
                    cardBackgroundStyle: preset.id,
                  })
                }
                type="button"
              >
                <span
                  className="relative block aspect-[1.62/1] overflow-hidden rounded-sm border border-black/10"
                  style={{ backgroundImage: preset.preview, backgroundSize: "cover", backgroundPosition: "center" }}
                >
                  <span className="absolute left-3 top-3 h-3 w-5 rounded-sm bg-[#f6c24a]" />
                  <span className="absolute bottom-3 left-3 h-1.5 w-20 rounded bg-white/80" />
                </span>
                <span className="mt-2 block truncate text-xs font-semibold text-black/65">{preset.label}</span>
              </button>
            ))}
          </div>
        </div>
        {allowLocalImageUploads ? (
          <>
            <button
              className={cn(
                "flex h-14 w-full items-center justify-center gap-2 rounded-md border border-dashed text-sm font-semibold transition hover:border-[var(--builder-primary)] hover:bg-[var(--builder-primary)]/10",
                draft.cardBackgroundImage ? "border-[var(--builder-primary)] bg-[var(--builder-primary)]/10 text-[var(--builder-primary)]" : "border-black/20 text-black/60",
              )}
              onClick={() => backgroundInputRef.current?.click()}
              type="button"
            >
              <ImageIcon className="size-4" />
              {draft.cardBackgroundImage ? "Replace background" : "Upload background"}
            </button>
            <input
              accept="image/*"
              className="hidden"
              onChange={(event) => handleImageUpload(event, (cardBackgroundImage) => onChange({ cardBackgroundImage, cardBackgroundStyle: undefined }))}
              ref={backgroundInputRef}
              type="file"
            />
          </>
        ) : (
          <p className="rounded-md border border-dashed border-black/15 bg-black/[0.02] p-3 text-xs leading-5 text-black/50">
            Provider image assets are staged and scanned in the publication
            controls below the designer.
          </p>
        )}
      </div>
    </aside>
  );
}

function CardDesignCanvas({ draft }: { draft: CardNetworkConfig }) {
  const activePreset = cardBackgroundPresets.find((preset) => preset.id === draft.cardBackgroundStyle);
  const isLightCard = activePreset
    ? ["aurora", "violet-token", "pink-haze", "white-mark"].includes(activePreset.id)
    : false;
  const cardStyle: CSSProperties = draft.cardBackgroundImage
    ? {
        backgroundImage: `linear-gradient(135deg, rgba(0, 0, 0, 0.24), rgba(0, 0, 0, 0.08)), url("${draft.cardBackgroundImage}")`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }
    : activePreset
      ? {
          backgroundImage: activePreset.preview,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }
    : { background: `linear-gradient(135deg, ${draft.colors.card}, ${draft.colors.cardGlow})` };

  return (
    <section className="theme-scrollbar overflow-auto bg-[#ecece7] p-6 text-black">
      <div className="mx-auto max-w-4xl">
        <div className="rounded-md border border-black/10 bg-white p-8 shadow-sm">
          <p className="text-center text-sm font-semibold uppercase tracking-[0.12em] text-black/45">Live preview</p>
          <div
            className="relative mx-auto mt-6 aspect-[1.62/1] w-full max-w-[520px] overflow-hidden rounded-[18px] border border-black/10 bg-cover bg-center p-8 shadow-2xl"
            style={cardStyle}
          >
            <div
              className={cn(
                "absolute inset-0",
                activePreset || draft.cardBackgroundImage
                  ? "bg-[linear-gradient(135deg,rgba(255,255,255,0.08),transparent_48%)]"
                  : "bg-[radial-gradient(circle_at_35%_30%,rgba(255,255,255,0.2),transparent_30%),linear-gradient(135deg,rgba(255,255,255,0.16),transparent_48%)]",
              )}
            />
            <div className="relative flex h-full flex-col justify-between">
              <div>
                <div
                  className={cn(
                    "grid size-12 place-items-center overflow-hidden rounded-md text-xs font-bold uppercase shadow-sm",
                    isLightCard ? "bg-black/5 text-black/75" : "bg-white/15 text-white",
                  )}
                >
                  {draft.logoImage ? (
                    <Image
                      alt={`${draft.name} logo`}
                      className="max-h-9 max-w-10 object-contain"
                      height={48}
                      src={draft.logoImage}
                      unoptimized
                      width={48}
                    />
                  ) : (
                    draft.logoMark || "Logo"
                  )}
                </div>
                <p className={cn("mt-4 text-xs font-semibold uppercase tracking-[0.34em]", isLightCard ? "text-black/45" : "text-white/60")}>
                  {draft.name}
                </p>
              </div>

              <div>
                <div className={cn("mb-8 flex items-end justify-between gap-4 border-t pt-6", isLightCard ? "border-black/10" : "border-white/15")}>
                  <p className={cn("text-2xl font-semibold tracking-[0.34em]", isLightCard ? "text-black/75" : "text-white")}>•••• •••• ••••</p>
                  <div className="text-right">
                    <p className={cn("text-sm", isLightCard ? "text-black/55" : "text-white/75")}>{draft.cardLabel}</p>
                    <p className={cn("mt-2 text-2xl font-semibold", isLightCard ? "text-black/75" : "text-white")}>{draft.lastFour}</p>
                  </div>
                </div>
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className={cn("text-[10px] font-semibold uppercase tracking-[0.22em]", isLightCard ? "text-black/35" : "text-white/45")}>Cardholder</p>
                    <p className={cn("mt-2 text-sm font-semibold", isLightCard ? "text-black/75" : "text-white")}>{draft.cardholder}</p>
                  </div>
                  <div className="flex -space-x-3">
                    <span className="block size-11 rounded-full bg-[#d77732]" />
                    <span className="block size-11 rounded-full bg-[#dda949]" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function CardDesignInspector({
  draft,
  onChange,
}: {
  draft: CardNetworkConfig;
  onChange: (patch: Partial<CardNetworkConfig>) => void;
}) {
  const setColor = (key: keyof CardNetworkConfig["colors"], value: string) => {
    onChange({ colors: { ...draft.colors, [key]: value } });
  };

  return (
    <aside className="theme-scrollbar hidden overflow-y-auto border-l border-black/10 bg-white lg:block">
      <div className="border-b border-black/10 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Palette className="size-4 text-[var(--builder-primary)]" />
          Card settings
        </div>
      </div>
      <div className="space-y-5 p-4">
        <InspectorTitle title="Card artwork" />
        <TextField label="Logo mark" value={draft.logoMark} onChange={(logoMark) => onChange({ logoMark })} />
        {draft.logoImage ? (
          <button
            className="flex h-10 w-full items-center justify-center rounded-md border border-black/10 text-sm font-semibold text-black/65 transition hover:border-[var(--builder-primary)] hover:text-[var(--builder-primary)]"
            onClick={() => onChange({ logoImage: undefined })}
            type="button"
          >
            Remove uploaded logo
          </button>
        ) : null}
        <TextField label="Card label" value={draft.cardLabel} onChange={(cardLabel) => onChange({ cardLabel })} />
        <TextField label="Cardholder" value={draft.cardholder} onChange={(cardholder) => onChange({ cardholder })} />
        <TextField label="Last four" value={draft.lastFour} onChange={(lastFour) => onChange({ lastFour })} />
        <label className="block">
          <span className="mb-2 block text-xs font-bold uppercase tracking-[0.14em] text-black/45">Card base</span>
          <input
            className="h-10 w-full rounded-md border border-black/10 px-3 text-sm"
            onChange={(event) => setColor("card", event.target.value)}
            value={draft.colors.card}
          />
        </label>
        <label className="block">
          <span className="mb-2 block text-xs font-bold uppercase tracking-[0.14em] text-black/45">Card glow</span>
          <input
            className="h-10 w-full rounded-md border border-black/10 px-3 text-sm"
            onChange={(event) => setColor("cardGlow", event.target.value)}
            value={draft.colors.cardGlow}
          />
        </label>
        {draft.cardBackgroundImage ? (
          <button
            className="flex h-10 w-full items-center justify-center rounded-md border border-black/10 text-sm font-semibold text-black/65 transition hover:border-[var(--builder-primary)] hover:text-[var(--builder-primary)]"
            onClick={() => onChange({ cardBackgroundImage: undefined })}
            type="button"
          >
            Remove uploaded background
          </button>
        ) : null}
      </div>
    </aside>
  );
}

function PreviewCanvas({
  draft,
  desktopPreviewWidth,
  enabledSignupSections,
  onSelectSection,
  previewSize,
  selectedPage,
  selectedSection,
  signupSectionOrder,
}: {
  draft: CardNetworkConfig;
  desktopPreviewWidth: DesktopPreviewWidth;
  enabledSignupSections: SignupSectionId[];
  onSelectSection: (section: SelectableEditorSectionId) => void;
  previewSize: PreviewSize;
  selectedPage: BuilderPage;
  selectedSection: SelectableEditorSectionId;
  signupSectionOrder: SignupSectionId[];
}) {
  const homepageSelectedSection = selectedSection === "hero" || isPageSectionId(selectedSection) ? selectedSection : "hero";
  const desktopWidth = desktopPreviewWidthOptions.find((option) => option.id === desktopPreviewWidth) ?? desktopPreviewWidthOptions[1];
  const previewFrameClass =
    previewSize === "desktop"
      ? cn("w-full overflow-hidden", desktopWidth.className)
      : "theme-scrollbar h-full w-full max-w-[390px] overflow-y-auto overflow-x-hidden";

  return (
    <section className="theme-scrollbar overflow-auto bg-white">
      <div className={cn("min-h-full", previewSize === "mobile" && "flex justify-center")}>
        <div
          className={cn(
            "bg-white",
            previewFrameClass,
          )}
        >
          {selectedPage === "homepage" ? (
            <NetworkBrandPage
              editorMode
              network={draft}
              onSelectSection={onSelectSection}
              previewMode={previewSize === "mobile" ? "mobile" : "responsive"}
              selectedSection={homepageSelectedSection}
            />
          ) : (
            <SignupPagePreview
              enabledSections={enabledSignupSections}
              network={draft}
              onSelectSection={onSelectSection}
              sectionOrder={signupSectionOrder}
              selectedSection={selectedSection}
            />
        )}
        </div>
      </div>
    </section>
  );
}

function SignupPagePreview({
  enabledSections,
  network,
  onSelectSection,
  sectionOrder,
  selectedSection,
}: {
  enabledSections: SignupSectionId[];
  network: CardNetworkConfig;
  onSelectSection: (section: SelectableEditorSectionId) => void;
  sectionOrder: SignupSectionId[];
  selectedSection: SelectableEditorSectionId;
}) {
  const isHeroSelected = selectedSection === "hero";
  const isPartnerSite = network.siteType === "partner";

  const renderSection = (sectionId: SignupSectionId) => {
    if (!enabledSections.includes(sectionId)) return null;

    const isSelected = selectedSection === sectionId;
    const label = signupSectionOptions.find((section) => section.id === sectionId)?.label ?? sectionId;
    const sectionChrome = cn(
      "relative cursor-pointer outline outline-0 outline-offset-[-3px] transition hover:outline-2 hover:outline-[var(--builder-primary)]/60",
      isSelected ? "outline-2 outline-[var(--builder-primary)]" : "",
    );
    const sectionProps = {
      key: sectionId,
      onClick: (event: React.MouseEvent<HTMLElement>) => {
        event.stopPropagation();
        onSelectSection(sectionId);
      },
    };

    if (sectionId === "signup-form") {
      return (
        <section {...sectionProps} className={cn(sectionChrome, "bg-white px-8 py-14")}>
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(420px,0.7fr)] lg:items-start">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--builder-primary)]">
                {isPartnerSite ? "Apply to launch" : `Join ${network.name}`}
              </p>
              <h2 className="mt-4 max-w-xl text-4xl font-semibold tracking-tight">
                {isPartnerSite ? "Create your card network in one guided flow" : "Create your supporter card in one guided flow"}
              </h2>
              <p className="mt-4 max-w-2xl text-base leading-7 text-black/60">
                {isPartnerSite
                  ? "Capture organization details, program goals, audience, and launch requirements before provisioning the distributor workspace."
                  : "Capture supporter details, confirm eligibility, and prepare card activation without sending people through a separate onboarding site."}
              </p>
              <div className="mt-8 grid gap-3 sm:grid-cols-3">
                {(isPartnerSite ? ["Org profile", "Program review", "Launch plan"] : ["2 min setup", "Secure profile", "Instant next steps"]).map((item) => (
                  <div key={item} className="rounded-md border border-black/10 bg-[#f6f6f3] px-4 py-3 text-sm font-semibold">
                    {item}
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-md border border-black/10 bg-[#fbfaf7] p-5 shadow-xl">
              <div className="grid gap-3">
                {(isPartnerSite
                  ? ["Organization name", "Work email", "Organization type", "Estimated audience size"]
                  : ["Full name", "Email address", "Campus or organization", "Preferred card name"]
                ).map((field) => (
                  <div className="rounded-md border border-black/10 bg-white px-4 py-3 text-sm text-black/45" key={field}>
                    {field}
                  </div>
                ))}
                <Button className="mt-2 h-11 bg-[var(--builder-primary)] text-white hover:bg-[var(--builder-primary)]/90">
                  {network.primaryCta}
                </Button>
              </div>
            </div>
          </div>
        </section>
      );
    }

    if (sectionId === "signup-benefits") {
      return (
        <section {...sectionProps} className={cn(sectionChrome, "bg-[var(--builder-surface)] px-8 py-14")}>
          <div className="mx-auto max-w-6xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--builder-primary)]">{label}</p>
            <div className="mt-4 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
              <h2 className="max-w-2xl text-4xl font-semibold tracking-tight">
                {isPartnerSite ? "Everything included in the partner launch package" : `Everything included with ${network.name}`}
              </h2>
              <p className="max-w-md text-sm leading-6 text-black/55">
                {isPartnerSite
                  ? "Reusable benefits explain the card-network platform before an organization applies."
                  : "Reusable benefits explain the program before a supporter submits the form."}
              </p>
            </div>
            <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {network.memberBenefits.slice(0, 4).map((item) => (
                <div className="rounded-md border border-black/10 bg-white p-5 shadow-sm" key={item}>
                  <BadgeCheck className="size-5 text-[var(--builder-primary)]" />
                  <p className="mt-4 text-sm font-semibold text-black/75">{item}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    }

    if (sectionId === "signup-eligibility") {
      return (
        <section {...sectionProps} className={cn(sectionChrome, "bg-white px-8 py-14")}>
          <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[0.8fr_1fr] lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--builder-primary)]">{label}</p>
              <h2 className="mt-4 text-4xl font-semibold tracking-tight">
                {isPartnerSite ? "Qualify the organization in minutes" : "Confirm eligibility in minutes"}
              </h2>
              <p className="mt-4 text-base leading-7 text-black/60">
                {isPartnerSite
                  ? "Keep the application path clear while capturing enough context for approval, provisioning, and launch planning."
                  : "Keep the decision path clear for supporters while preserving the compliance and approval steps your team needs."}
              </p>
            </div>
            <div className="grid gap-3">
              {network.features.slice(0, 3).map((item) => (
                <div className="flex items-center gap-3 rounded-md border border-black/10 bg-[#f6f6f3] p-4" key={item}>
                  <BadgeCheck className="size-4 text-[var(--builder-primary)]" />
                  <span className="text-sm font-medium text-black/70">{item}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    }

    if (sectionId === "signup-trust") {
      return (
        <section {...sectionProps} className={cn(sectionChrome, "bg-[#191917] px-8 py-14 text-white")}>
          <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[1fr_0.9fr]">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--builder-accent)]">{label}</p>
              <h2 className="mt-4 text-4xl font-semibold tracking-tight">
                {isPartnerSite ? "Built for secure network provisioning" : "Built for secure supporter access"}
              </h2>
              <p className="mt-4 max-w-2xl text-base leading-7 text-white/65">
                {isPartnerSite
                  ? "Applications, approvals, distributor setup, card configuration, and launch tasks stay connected inside one partner workflow."
                  : "Supporter identity, card activation, and rewards access stay connected inside one branded enrollment path."}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {network.stats.slice(0, 3).map((stat) => (
                <div key={stat.label} className="rounded-md border border-white/10 bg-white/10 p-4">
                  <p className="text-2xl font-semibold">{stat.value}</p>
                  <p className="mt-2 text-xs uppercase tracking-[0.14em] text-white/50">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    }

    return (
      <section
        {...sectionProps}
        className={cn(sectionChrome, "bg-[var(--builder-surface)] px-8 py-14")}
      >
        <div className="mx-auto max-w-6xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--builder-primary)]">{label}</p>
          <h2 className="mt-4 text-4xl font-semibold tracking-tight">
            {isPartnerSite ? "Common launch questions" : "Common signup questions"}
          </h2>
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {network.features.slice(0, 4).map((item, index) => (
              <div className="rounded-md border border-black/10 bg-white p-5 shadow-sm" key={item}>
                <p className="text-sm font-semibold">Question {index + 1}</p>
                <p className="mt-3 text-sm leading-6 text-black/60">{item}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  };

  return (
    <main className="min-h-screen overflow-x-hidden bg-[var(--builder-surface)] text-[var(--builder-ink)]">
      <header className="border-b border-black/10 bg-[var(--builder-tint)] px-8 py-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-md bg-[var(--builder-secondary)] text-sm font-bold text-white">
              {network.logoMark}
            </div>
            <span className="truncate text-lg font-semibold">{network.name}</span>
          </div>
          <nav className="hidden items-center gap-8 text-sm font-semibold text-black/55 md:flex">
            <span>{isPartnerSite ? "Package" : "Benefits"}</span>
            <span>{isPartnerSite ? "Fit" : "Eligibility"}</span>
            <span>{isPartnerSite ? "Provisioning" : "Security"}</span>
          </nav>
          <Button className="h-10 shrink-0 bg-[var(--builder-primary)] px-4 text-sm text-white hover:bg-[var(--builder-primary)]/90">
            {isPartnerSite ? "Apply" : "Sign up"}
          </Button>
        </div>
      </header>
      <section
        className={cn(
          "relative cursor-pointer bg-[var(--builder-secondary)] px-8 py-20 text-white outline outline-0 outline-offset-[-3px] transition",
          "hover:outline-2 hover:outline-[var(--builder-primary)]/60",
          isHeroSelected ? "outline-2 outline-[var(--builder-primary)]" : "",
        )}
        onClick={(event) => {
          event.stopPropagation();
          onSelectSection("hero");
        }}
      >
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1fr_380px] lg:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--builder-accent)]">{network.tagline}</p>
            <h1 className="mt-6 max-w-3xl text-6xl font-semibold leading-[0.95] tracking-tight">
              {isPartnerSite ? "Apply to launch your card network" : `Create your ${network.name} supporter account`}
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-white/75">
              {isPartnerSite
                ? "Tell us about the organizations you serve, the audience you want to activate, and the card program you want to launch."
                : "Sign up for the branded card, rewards, and supporter access in one guided flow."}
            </p>
          </div>
          <div className="rounded-md border border-white/10 bg-white/10 p-5 backdrop-blur">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/50">Program snapshot</p>
            <div className="mt-5 grid gap-3">
              {network.stats.slice(0, 3).map((stat) => (
                <div key={stat.label} className="flex items-center justify-between border-t border-white/10 pt-3">
                  <span className="text-sm text-white/60">{stat.label}</span>
                  <span className="text-xl font-semibold">{stat.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      {sectionOrder.map(renderSection)}
    </main>
  );
}

function Inspector({
  draft,
  selectedSection,
  tab,
  onTabChange,
  onChange,
}: {
  draft: CardNetworkConfig;
  selectedSection: SelectableEditorSectionId;
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  onChange: (patch: Partial<CardNetworkConfig>) => void;
}) {
  return (
    <aside className="theme-scrollbar hidden overflow-y-auto border-l border-black/10 bg-white lg:block">
      <div className="border-b border-black/10 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <PanelRight className="size-4 text-[var(--builder-primary)]" />
          Inspector
        </div>
        <div className="mt-4 grid grid-cols-4 rounded-md border border-black/10 bg-[#f6f6f3] p-1">
          {(["content", "theme"] as InspectorTab[]).map((item) => (
            <button
              key={item}
              className={cn(
                "h-8 rounded-md text-xs font-bold capitalize",
                tab === item ? "bg-white shadow-sm" : "text-black/45",
              )}
              onClick={() => onTabChange(item)}
              type="button"
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4">
        {tab === "content" ? (
          <div className="space-y-8">
            <ContentInspector draft={draft} selectedSection={selectedSection} onChange={onChange} />
            <div className="border-t border-black/10 pt-6">
              <ModulesInspector draft={draft} onChange={onChange} />
            </div>
          </div>
        ) : null}
        {tab === "theme" ? <ThemeInspector draft={draft} onChange={onChange} /> : null}
      </div>
    </aside>
  );
}

function ContentInspector({
  draft,
  selectedSection,
  onChange,
}: {
  draft: CardNetworkConfig;
  selectedSection: SelectableEditorSectionId;
  onChange: (patch: Partial<CardNetworkConfig>) => void;
}) {
  const selectedPageSection = isPageSectionId(selectedSection) ? selectedSection : null;
  const selectedPageSectionContent = selectedPageSection ? getPageSectionContent(draft, selectedPageSection) : null;

  const updateSection = (field: "eyebrow" | "title" | "body", value: string) => {
    if (!selectedPageSection || !selectedPageSectionContent) return;

    const content: SectionContent = {
      ...selectedPageSectionContent,
      [field]: value,
    };

    onChange({
      sectionContent: {
        ...draft.sectionContent,
        [selectedPageSection]: content,
      },
    });
  };

  return (
    <div className="space-y-5">
      <InspectorTitle title={selectedSection === "hero" ? "Hero content" : "Section content"} />

      {selectedSection === "hero" ? (
        <>
          <TextField label="Brand name" value={draft.name} onChange={(name) => onChange({ name })} />
          <TextField label="Tagline" value={draft.tagline} onChange={(tagline) => onChange({ tagline })} />
          <TextField label="Headline" value={draft.headline} onChange={(headline) => onChange({ headline })} />
          <TextArea label="Subheadline" value={draft.subheadline} onChange={(subheadline) => onChange({ subheadline })} />
          <TextField label="Primary CTA" value={draft.primaryCta} onChange={(primaryCta) => onChange({ primaryCta })} />
          <TextField label="Secondary CTA" value={draft.secondaryCta} onChange={(secondaryCta) => onChange({ secondaryCta })} />
          <TextField label="Card label" value={draft.cardLabel} onChange={(cardLabel) => onChange({ cardLabel })} />
        </>
      ) : selectedPageSectionContent ? (
        <>
          <TextField
            label="Eyebrow"
            value={selectedPageSectionContent.eyebrow}
            onChange={(value) => updateSection("eyebrow", value)}
          />
          <TextField
            label="Title"
            value={selectedPageSectionContent.title}
            onChange={(value) => updateSection("title", value)}
          />
          <TextArea
            label="Body"
            value={selectedPageSectionContent.body}
            onChange={(value) => updateSection("body", value)}
          />
        </>
      ) : (
        <div className="rounded-md border border-black/10 bg-[#f6f6f3] p-4 text-sm leading-6 text-black/60">
          This section is composed from reusable product copy and module config. Use the content and theme tabs to change
          what appears here.
        </div>
      )}
    </div>
  );
}

function ThemeInspector({
  draft,
  onChange,
}: {
  draft: CardNetworkConfig;
  onChange: (patch: Partial<CardNetworkConfig>) => void;
}) {
  const setColor = (key: keyof CardNetworkConfig["colors"], value: string) => {
    onChange({ colors: { ...draft.colors, [key]: value } });
  };

  return (
    <div className="space-y-5">
      <InspectorTitle title="Brand theme" />
      {Object.entries(draft.colors).map(([key, value]) => (
        <label key={key} className="block">
          <span className="mb-2 block text-xs font-bold uppercase tracking-[0.14em] text-black/45">{key}</span>
          <div className="flex gap-2">
            <input
              className="h-10 w-12 rounded-md border border-black/10 bg-white p-1"
              onChange={(event) => setColor(key as keyof CardNetworkConfig["colors"], event.target.value)}
              type="color"
              value={value}
            />
            <input
              className="h-10 min-w-0 flex-1 rounded-md border border-black/10 px-3 text-sm"
              onChange={(event) => setColor(key as keyof CardNetworkConfig["colors"], event.target.value)}
              value={value}
            />
          </div>
        </label>
      ))}
    </div>
  );
}

function ModulesInspector({
  draft,
  onChange,
}: {
  draft: CardNetworkConfig;
  onChange: (patch: Partial<CardNetworkConfig>) => void;
}) {
  return (
    <div className="space-y-5">
      <InspectorTitle title="Product modules" />
      <ListEditor
        label="Hero feature bullets"
        items={draft.features}
        onChange={(features) => onChange({ features })}
      />
      <ListEditor
        label="Admin modules"
        items={draft.adminTools}
        onChange={(adminTools) => onChange({ adminTools })}
      />
      <ListEditor
        label="Supporter modules"
        items={draft.memberBenefits}
        onChange={(memberBenefits) => onChange({ memberBenefits })}
      />
    </div>
  );
}

function InspectorTitle({ title }: { title: string }) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--builder-primary)]">Edit config</p>
      <h2 className="mt-1 text-xl font-semibold">{title}</h2>
    </div>
  );
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-bold uppercase tracking-[0.14em] text-black/45">{label}</span>
      <input
        className="h-10 w-full rounded-md border border-black/10 px-3 text-sm outline-none focus:border-[var(--builder-primary)]"
        onChange={(event) => onChange(event.target.value)}
        value={value}
      />
    </label>
  );
}

function TextArea({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-bold uppercase tracking-[0.14em] text-black/45">{label}</span>
      <textarea
        className="min-h-28 w-full resize-y rounded-md border border-black/10 px-3 py-2 text-sm leading-6 outline-none focus:border-[var(--builder-primary)]"
        onChange={(event) => onChange(event.target.value)}
        value={value}
      />
    </label>
  );
}

function ListEditor({
  label,
  items,
  onChange,
}: {
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
}) {
  return (
    <div>
      <p className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-black/45">{label}</p>
      <div className="space-y-2">
        {items.map((item, index) => (
          <input
            key={`${label}-${index}`}
            className="h-10 w-full rounded-md border border-black/10 px-3 text-sm outline-none focus:border-[var(--builder-primary)]"
            onChange={(event) => {
              const next = [...items];
              next[index] = event.target.value;
              onChange(next);
            }}
            value={item}
          />
        ))}
      </div>
      <Button
        className="mt-3 w-full"
        onClick={() => onChange([...items, "New module"])}
        type="button"
        variant="outline"
      >
        <Sparkles />
        Add item
      </Button>
    </div>
  );
}
