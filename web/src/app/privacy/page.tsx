import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";

export const metadata: Metadata = { title: `Privacy · ${SITE.brand.name}` };

const UPDATED = "1 December 2026";

export default function Privacy() {
  const who = `the team behind ${SITE.brand.name}`;
  const contact = SITE.links.x ? (
    <a href={SITE.links.x} target="_blank" rel="noreferrer" className="text-sea hover:underline">our X account</a>
  ) : (
    <>our official channels</>
  );

  const sections: DocSection[] = [
    {
      id: "about",
      title: "About this policy",
      body: (
        <p>
          This policy explains what {who} collects when you use this website, why, and your choices. There are no accounts, no sign-ups and no email lists: the Site works from
          your wallet and public blockchain data. See also the <Link href="/terms" className="text-sea hover:underline">Terms</Link>.
        </p>
      ),
    },
    {
      id: "collect",
      title: "What we collect",
      body: (
        <>
          <Bullets
            items={[
              <>
                <b className="text-text">When you connect a wallet:</b> your address is read in your browser to show your shares. Balances are read straight from Elysium; we
                don&apos;t store your address.
              </>,
              <>
                <b className="text-text">Server logs:</b> our hosting provider may keep standard request logs (such as IP address and time) for security, for a short period.
              </>,
            ]}
          />
          <p>We don&apos;t collect names, emails, ID documents, private keys or seed phrases, and we never ask for them.</p>
        </>
      ),
    },
    {
      id: "storage",
      title: "Cookies and local storage",
      body: (
        <p>
          We don&apos;t use advertising or analytics trackers. Your wallet library remembers in your browser which wallet you connected; you can clear it at any time.
        </p>
      ),
    },
    {
      id: "public",
      title: "What's public anyway",
      body: <p>Everything on Elysium (chain {ELYSIUM.id}) is public: deposits, withdrawals and every option are visible to anyone on the explorer.</p>,
    },
    {
      id: "share",
      title: "Who else is involved",
      body: (
        <Bullets
          items={[
            <>The Elysium RPC provider, which your browser and our server query for on-chain data.</>,
            <>Our hosting provider.</>,
            <>Your wallet app, which handles your keys and signatures on your device.</>,
          ]}
        />
      ),
    },
    {
      id: "rights",
      title: "Your choices",
      body: (
        <p>
          You can read the dashboard without connecting a wallet. If you&apos;re in the EU or UK you have rights of access, correction and objection, and can complain to your
          data protection authority. Contact us through {contact}.
        </p>
      ),
    },
    { id: "changes", title: "Changes", body: <p>If this policy changes, we&apos;ll update the date at the top and announce significant changes on our channels.</p> },
  ];

  return (
    <DocLayout
      label="Legal"
      title="Privacy policy"
      sub={`LAST UPDATED ${UPDATED.toUpperCase()}`}
      summary={<Bullets items={[<>No accounts, no emails, no trackers. We never ask for your keys.</>, <>Everything on Elysium is public by nature; we just display it.</>]} />}
      sections={sections}
    />
  );
}
