import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";

export const metadata: Metadata = { title: `Terms · ${SITE.brand.name}` };

const UPDATED = "1 December 2026";

export default function Terms() {
  const n = SITE.brand.name;
  const st = SITE.stock.symbol;
  const who = `the team behind ${n} (“${n}”, “we”, “us”)`;
  const contact = SITE.links.x ? (
    <a href={SITE.links.x} target="_blank" rel="noreferrer" className="text-sea hover:underline">our X account</a>
  ) : (
    <>our official channels</>
  );

  const sections: DocSection[] = [
    {
      id: "agreement",
      title: "These terms",
      body: (
        <p>
          These terms are an agreement between you and {who}. They cover this website and its tools: the vault dashboard, deposits, withdrawals and closing rounds (the
          &ldquo;Site&rdquo;). By using the Site you accept them. How we handle data is in the <Link href="/privacy" className="text-sea hover:underline">Privacy Policy</Link>.
        </p>
      ),
    },
    {
      id: "eligibility",
      title: "Who can use it",
      body: (
        <p>
          You must be at least 18 and able to enter a binding agreement where you live. Don&apos;t use the Site if you&apos;re on a sanctions list, act for someone who is, or are
          in a place where using it would break the law.
        </p>
      ),
    },
    {
      id: "service",
      title: "What the Site is",
      body: (
        <>
          <p>
            The Site is an interface to the Wheelhouse vault, a public smart contract on Elysium (chain {ELYSIUM.id}). It is non-custodial: we never hold your funds or keys, and
            every transaction is signed by you in your own wallet. Transactions on Elysium are final once confirmed.
          </p>
          <p>The vault writes options on Elystrike, a separate options desk with its own contracts and terms.</p>
        </>
      ),
    },
    {
      id: "vault",
      title: "How the vault works",
      body: (
        <Bullets
          items={[
            <>The vault sells cash-secured puts and covered calls on {st}. Its results depend on where {st} trades when its options expire, and on the premiums buyers pay.</>,
            <>When a put is exercised the vault buys {st} at the strike, and when a call is exercised it sells {st} at the strike. Your share follows what the vault holds.</>,
            <>The manager chooses strikes and premiums within the limits the contract enforces, which are listed on the Site and in the Docs.</>,
            <>A performance fee, shown on the Site, is taken from premiums when a round closes.</>,
            <>Deposits and withdrawals open between rounds. Withdrawals pay HYPE and any stock the vault holds, or all HYPE by selling the stock through the pool.</>,
          ]}
        />
      ),
    },
    {
      id: "conduct",
      title: "Fair use",
      body: (
        <Bullets
          items={[
            <>Don&apos;t attack, overload or try to disrupt the Site or its contracts.</>,
            <>Don&apos;t use the Site to mislead others or break the law.</>,
            <>If you find a security issue, tell us through {contact} rather than exploiting it.</>,
          ]}
        />
      ),
    },
    {
      id: "changes",
      title: "Changes",
      body: (
        <p>
          We may update these terms; the date at the top shows the latest version, and we&apos;ll announce significant changes on our channels. Continuing to use the Site means
          you accept the updated terms. If any part can&apos;t be enforced, the rest still applies.
        </p>
      ),
    },
    { id: "contact", title: "Contact", body: <p>Questions about these terms: {contact}.</p> },
  ];

  return (
    <DocLayout
      label="Legal"
      title="Terms of use"
      sub={`LAST UPDATED ${UPDATED.toUpperCase()}`}
      summary={
        <Bullets
          items={[
            <>The Site is a non-custodial interface: you keep your own wallet, and we never hold your funds.</>,
            <>The vault sells options on {st}; your share follows what it holds when each round closes.</>,
            <>Deposits and withdrawals open between rounds.</>,
          ]}
        />
      }
      sections={sections}
    />
  );
}
