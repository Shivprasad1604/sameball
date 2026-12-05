"use client";
/**
 * Client shell for match screens: waits for hydration (settings live in
 * localStorage), runs the tick loop, applies reduced-motion / quiet flags.
 */
import { useEffect, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useMounted, useRuntime } from "@/lib/runtime/hooks";
import { useSettings } from "@/lib/store/settings";
import { Toasts } from "@/components/ui/Toasts";
import { Gilli } from "@/components/mascot/Gilli";
import { useAi } from "@/lib/store/ai";
import { setLiveAnchoring } from "@/lib/runtime/runtime";

// Developer tool: kept out of the main bundle.
const DebugDrawer = dynamic(
  () => import("@/components/debug/DebugDrawer").then((m) => m.DebugDrawer),
  {
    ssr: false,
  },
);

export function AppShell({ children, quiet = false }: { children: ReactNode; quiet?: boolean }) {
  const mounted = useMounted();
  useRuntime();
  const reducedMotion = useSettings((s) => s.reducedMotion);
  const dataSaver = useSettings((s) => s.dataSaver);
  const aiMode = useAi((s) => s.mode);
  const loadAi = useAi((s) => s.load);
  useEffect(() => void loadAi(), [loadAi]);
  useEffect(() => {
    if (aiMode !== "unknown") setLiveAnchoring(aiMode === "live");
  }, [aiMode]);
  useEffect(() => {
    const el = document.documentElement;
    el.dataset.reducedMotion = String(reducedMotion || dataSaver);
    el.dataset.quiet = String(quiet || dataSaver);
    return () => {
      el.dataset.quiet = "false";
    };
  }, [reducedMotion, dataSaver, quiet]);
  if (!mounted)
    return (
      <div className="grid min-h-dvh place-items-center" aria-busy="true">
        <Gilli mood="idle" size={72} label="Loading" />
      </div>
    );
  return (
    <>
      {children}
      <Toasts />
      <DebugDrawer />
    </>
  );
}
