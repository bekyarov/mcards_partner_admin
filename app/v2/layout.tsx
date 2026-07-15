export default function V2Layout({ children }: { children: React.ReactNode }) {
  return <div className="v2-theme min-h-screen bg-[var(--v2-app-bg)] text-[var(--v2-text)]">{children}</div>;
}
