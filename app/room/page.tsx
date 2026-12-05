import { AppShell } from "@/components/layout/AppShell";
import { RoomScreen } from "@/components/layout/RoomScreen";

export const metadata = { title: "Room · SAME BALL" };

export default function RoomPage() {
  return (
    <AppShell>
      <RoomScreen />
    </AppShell>
  );
}
