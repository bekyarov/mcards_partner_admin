"use client";

import type { ReactNode } from "react";
import { Monitor, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type BuilderPreviewDevice = "desktop" | "mobile";
export type BuilderDesktopWidth = "960" | "1200" | "1440" | "full";
export type BuilderInspectorTab = "sections" | "content" | "theme";

export const builderDesktopWidths: Array<{
  id: BuilderDesktopWidth;
  label: string;
  width: string;
}> = [
  { id: "960", label: "960", width: "960px" },
  { id: "1200", label: "1200", width: "1200px" },
  { id: "1440", label: "1440", width: "1440px" },
  { id: "full", label: "Full", width: "100%" },
];

export function BuilderViewportControls({
  desktopWidth,
  device,
  onDesktopWidthChange,
  onDeviceChange,
}: {
  desktopWidth: BuilderDesktopWidth;
  device: BuilderPreviewDevice;
  onDesktopWidthChange: (width: BuilderDesktopWidth) => void;
  onDeviceChange: (device: BuilderPreviewDevice) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <div
        aria-label="Preview device"
        className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-1"
        role="group"
      >
        <Button
          aria-label="Desktop preview"
          className="size-8"
          onClick={() => onDeviceChange("desktop")}
          size="icon"
          variant={device === "desktop" ? "secondary" : "ghost"}
        >
          <Monitor className="size-4" />
        </Button>
        <Button
          aria-label="Mobile preview"
          className="size-8"
          onClick={() => onDeviceChange("mobile")}
          size="icon"
          variant={device === "mobile" ? "secondary" : "ghost"}
        >
          <Smartphone className="size-4" />
        </Button>
      </div>
      {device === "desktop" ? (
        <select
          aria-label="Desktop preview width"
          className="h-10 min-w-28 rounded-lg border border-zinc-200 bg-white px-3 text-sm font-medium"
          onChange={(event) =>
            onDesktopWidthChange(event.target.value as BuilderDesktopWidth)
          }
          value={desktopWidth}
        >
          {builderDesktopWidths.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      ) : null}
    </div>
  );
}

export function BuilderInspectorTabs({
  activeTab,
  onChange,
}: {
  activeTab: BuilderInspectorTab;
  onChange: (tab: BuilderInspectorTab) => void;
}) {
  return (
    <div
      aria-label="Site editor panels"
      className="grid grid-cols-3 rounded-xl bg-zinc-100 p-1"
      role="tablist"
    >
      {(["sections", "content", "theme"] as const).map((tab) => (
        <button
          aria-selected={activeTab === tab}
          className={cn(
            "rounded-lg px-3 py-2 text-sm font-semibold capitalize text-zinc-500 transition-colors",
            activeTab === tab &&
              "bg-white text-zinc-950 shadow-sm ring-1 ring-zinc-200"
          )}
          key={tab}
          onClick={() => onChange(tab)}
          role="tab"
          type="button"
        >
          {tab}
        </button>
      ))}
    </div>
  );
}

export function BuilderCanvas({
  children,
  desktopWidth,
  device,
}: {
  children: ReactNode;
  desktopWidth: BuilderDesktopWidth;
  device: BuilderPreviewDevice;
}) {
  const width =
    device === "mobile"
      ? "390px"
      : builderDesktopWidths.find((option) => option.id === desktopWidth)
          ?.width ?? "1200px";

  return (
    <div className="h-full min-h-0 overflow-auto bg-[#f4f4f5] p-3 md:p-6">
      <div
        className="mx-auto min-h-full overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm transition-[width] duration-200"
        style={{ width, maxWidth: "100%" }}
      >
        {children}
      </div>
    </div>
  );
}
