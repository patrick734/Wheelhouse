import { Contracts } from "@/components/contracts";
import { DepositPanel } from "@/components/deposit";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { Hero } from "@/components/hero";
import { History } from "@/components/history";
import { Round } from "@/components/round";

export default function Home() {
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-4 px-4 pb-16 sm:px-6">
        <Hero />
        <DepositPanel />
        <Round />
        <History />
        <Contracts />
      </main>
      <Footer />
    </div>
  );
}
