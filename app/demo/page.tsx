import { AppShell } from "@/components/layout/AppShell";
import { Header } from "@/components/layout/Header";
import { DemoScreen } from "@/components/demo/DemoScreen";

export const metadata = { title: "Demo · SAME BALL" };

export default function DemoPage() {
  return (
    <AppShell>
      <Header />
      <DemoScreen />
    </AppShell>
  );
}
