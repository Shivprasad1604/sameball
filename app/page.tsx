import Link from "next/link";
import { Gilli } from "@/components/mascot/Gilli";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center gap-6 p-6">
      <div className="heartbeat w-fit">
        <Gilli mood="idle" size={96} label="Gilli, the SAME BALL mascot" />
      </div>
      <h1 className="-rotate-1 font-display text-5xl leading-none font-extrabold tracking-tight sm:text-6xl">
        Your screen is 40 seconds behind.{" "}
        <span className="text-lime">Your group chat isn&apos;t.</span>
      </h1>
      <p className="text-lg text-muted">
        SAME BALL holds every reaction until <em>your</em> screen shows the ball, and catches you up
        after ads. Every fan, every ball, their own moment.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/demo"
          className="rounded-xl border-2 border-black bg-lime px-5 py-3 text-lg font-bold text-ink shadow-[3px_3px_0_#000] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          ▶ Watch the demo
        </Link>
        <Link
          href="/onboarding"
          className="rounded-xl border-2 border-black bg-surface-2 px-5 py-3 text-lg font-bold shadow-[3px_3px_0_#000] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Try it yourself →
        </Link>
      </div>
      <p className="text-sm text-muted">Concept prototype · Simulated match · demo data</p>
    </main>
  );
}
