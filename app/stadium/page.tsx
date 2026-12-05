import { AppShell } from "@/components/layout/AppShell";
import { StadiumScreen } from "@/components/stadium/StadiumScreen";

export const metadata = { title: "Stadium Mode · SAME BALL" };

export default function StadiumPage() {
  return (
    <AppShell>
      <StadiumScreen />
    </AppShell>
  );
}
