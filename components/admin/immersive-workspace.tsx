"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

export const adminWorkspaceToolbarSlotId = "admin-workspace-toolbar";
export const adminWorkspaceInspectorSlotId = "admin-workspace-inspector";

function subscribeToWorkspaceSlots(onStoreChange: () => void) {
  const frame = window.requestAnimationFrame(onStoreChange);
  return () => window.cancelAnimationFrame(frame);
}

function getToolbarSlotSnapshot() {
  return document.getElementById(adminWorkspaceToolbarSlotId);
}

function getInspectorSlotSnapshot() {
  return document.getElementById(adminWorkspaceInspectorSlotId);
}

function getServerSlotSnapshot() {
  return null;
}

export type AdminWorkspaceChrome = {
  mode: "immersive";
  inspectorWidth: "normal" | "wide";
};

type AdminWorkspaceChromeContextValue = {
  register: (chrome: AdminWorkspaceChrome) => () => void;
};

const AdminWorkspaceChromeContext =
  createContext<AdminWorkspaceChromeContextValue | null>(null);

export function AdminWorkspaceChromeProvider({
  children,
  onChromeChange,
}: {
  children: ReactNode;
  onChromeChange: (chrome: AdminWorkspaceChrome | null) => void;
}) {
  const activeRegistration = useRef<symbol | null>(null);
  const register = useCallback(
    (chrome: AdminWorkspaceChrome) => {
      const registrationId = Symbol("admin-workspace");
      activeRegistration.current = registrationId;
      onChromeChange(chrome);
      return () => {
        if (activeRegistration.current === registrationId) {
          activeRegistration.current = null;
          onChromeChange(null);
        }
      };
    },
    [onChromeChange]
  );
  const value = useMemo(() => ({ register }), [register]);

  return (
    <AdminWorkspaceChromeContext.Provider value={value}>
      {children}
    </AdminWorkspaceChromeContext.Provider>
  );
}

export function AdminImmersiveWorkspace({
  children,
  inspector,
  inspectorWidth = "normal",
  mobileInspector,
  toolbar,
}: {
  children: ReactNode;
  inspector: ReactNode;
  inspectorWidth?: AdminWorkspaceChrome["inspectorWidth"];
  mobileInspector?: ReactNode;
  toolbar: ReactNode;
}) {
  const context = useContext(AdminWorkspaceChromeContext);
  const toolbarTarget = useSyncExternalStore(
    subscribeToWorkspaceSlots,
    getToolbarSlotSnapshot,
    getServerSlotSnapshot
  );
  const inspectorTarget = useSyncExternalStore(
    subscribeToWorkspaceSlots,
    getInspectorSlotSnapshot,
    getServerSlotSnapshot
  );

  if (!context) {
    throw new Error(
      "AdminImmersiveWorkspace must be rendered inside AdminShell"
    );
  }

  useLayoutEffect(
    () =>
      context.register({
        mode: "immersive",
        inspectorWidth,
      }),
    [context, inspectorWidth]
  );

  return (
    <>
      {toolbarTarget ? createPortal(toolbar, toolbarTarget) : null}
      {inspectorTarget ? createPortal(inspector, inspectorTarget) : null}
      {children}
      {mobileInspector ? (
        <div className="max-h-[70vh] overflow-y-auto border-t border-[var(--app-border)] bg-white lg:hidden">
          {mobileInspector}
        </div>
      ) : null}
    </>
  );
}
