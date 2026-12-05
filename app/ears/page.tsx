import { AppShell } from "@/components/layout/AppShell";
import { Header } from "@/components/layout/Header";
import { EarsScreen } from "@/components/ears/EarsScreen";

export const metadata = { title: "Ears On · SAME BALL" };

export default function EarsPage() {
  return (
    <AppShell>
      <Header />
      <main>
        <EarsScreen />
      </main>
    </AppShell>
  );
}
