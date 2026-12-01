import type { Metadata } from "next";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";

export const metadata: Metadata = { title: `Docs · ${SITE.brand.name}` };

function Code({ children }: { children: string }) {
  return <pre className="num overflow-x-auto border border-line bg-panel-2 p-3.5 text-[12px] leading-relaxed text-soft">{children}</pre>;
}

function A({ address }: { address?: string }) {
  if (!address) return <span className="num text-[12px] text-dim">at launch</span>;
  return (
    <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="num break-all text-[12px] text-sea hover:underline">
      {address} ↗
    </a>
  );
}

export default function Docs() {
  const st = SITE.stock.symbol;
  const t = SITE.brand.ticker;
  const sections: DocSection[] = [
    {
      id: "overview",
      title: "What Wheelhouse is",
      body: (
        <>
          <p>
            Wheelhouse is a HYPE vault on Elysium mainnet (chain {ELYSIUM.id}) that runs the &ldquo;wheel&rdquo;, an options strategy, on {SITE.stock.name} ({st}). Each round it
            sells options on Elystrike, Elysium&apos;s peer-to-peer options desk, and keeps the premiums buyers pay.
          </p>
          <p>Elystrike settles physically: a put buyer hands over the stock and takes the HYPE, a call buyer pays the HYPE and takes the stock. No price feed is involved.</p>
        </>
      ),
    },
    {
      id: "wheel",
      title: "The wheel",
      body: (
        <Bullets
          items={[
            <><b className="text-text">Holding HYPE:</b> the vault sells cash-secured puts. It locks strike × size in HYPE; the buyer pays a premium.</>,
            <>If {st} stays above the strike, the put expires: the HYPE comes back and the vault keeps the premium.</>,
            <>If the buyer exercises, the vault buys {st} at the strike, so it now holds stock (and still keeps the premium).</>,
            <><b className="text-text">Holding {st}:</b> the vault sells covered calls on it. If the call is exercised, the stock is sold at the strike and the vault is back in HYPE.</>,
            <>Either way every premium stays in the vault, less Elystrike&apos;s fee and the vault&apos;s performance fee.</>,
          ]}
        />
      ),
    },
    {
      id: "rounds",
      title: "Rounds, deposits and withdrawals",
      body: (
        <>
          <p>
            The vault works in rounds of up to a week. While a round runs, its collateral is on the desk, so deposits and withdrawals pause. Between rounds they open, for a
            guaranteed minimum window.
          </p>
          <Bullets
            items={[
              <><b className="text-text">Deposit:</b> send HYPE. If the vault holds {st} at the time, part of your HYPE buys {st} through the pool first so your deposit matches the vault&apos;s mix (or bring both yourself).</>,
              <><b className="text-text">Withdraw:</b> take your share of the HYPE and the {st}, or everything as HYPE (the {st} part is sold through the pool).</>,
              <><b className="text-text">Shares are priced in kind:</b> your share of everything the vault holds. Nothing is valued with a price, so no one can move a price to change what your shares are worth.</>,
              <>Anyone can close a round once its options have expired, from the site or the contract.</>,
            ]}
          />
        </>
      ),
    },
    {
      id: "manager",
      title: "What the manager does, and can't do",
      body: (
        <>
          <p>
            A manager wallet starts rounds and chooses each option&apos;s size, strike and premium. Those choices drive the vault&apos;s results, so the manager is trusted to price
            options sensibly. The contract limits what it can do:
          </p>
          <Bullets
            items={[
              <>It can only write and cancel the vault&apos;s options on Elystrike. It can&apos;t withdraw or move depositors&apos; funds.</>,
              <>Put strikes stay at or below the HYPE / {st} pool price when written; call strikes at or above it. Premiums have a minimum.</>,
              <>Every option expires by the end of its round; rounds have a maximum length and a minimum gap between them.</>,
              <>The owner (meant to be a multisig) can change those limits only within hard caps written into the contract, and can replace the manager.</>,
            ]}
          />
        </>
      ),
    },
    {
      id: "fees",
      title: "Fees and $" + t,
      body: (
        <p>
          When a round closes, a performance fee (a share of that round&apos;s premiums, shown on the site) goes to the fee recipient. Nothing is taken from deposits. Once ${t}{" "}
          launches on Montra, the fee recipient becomes a buyback vault that buys ${t} and burns it.
        </p>
      ),
    },
    {
      id: "contracts",
      title: "Contracts & addresses",
      body: (
        <div className="space-y-2">
          {[
            ["Wheelhouse vault", SITE.addresses.vault],
            ["Elystrike options desk", SITE.addresses.desk],
            [st, SITE.stock.address],
            ["Uniswap v4 PoolManager", SITE.addresses.poolManager],
            [`$${t} token`, SITE.addresses.token],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <span className="text-text">{k}</span>
              <A address={v || undefined} />
            </div>
          ))}
        </div>
      ),
    },
    {
      id: "operators",
      title: "For the team: running a round",
      body: (
        <>
          <p>From the project&apos;s <span className="num">web</span> folder, with the manager wallet:</p>
          <Code>{`npm run round -- status
npm run round -- start
npm run round -- put  --size 20 --strike 2.2 --premium 0.6 --days 6
npm run round -- call --size 20 --strike 2.5 --premium 0.5 --days 6
npm run round -- cancel --id 41
npm run round -- end`}</Code>
          <p>Strikes are in HYPE per whole {st}. The script shows the pool price and the limits before sending, and asks for the key in a hidden prompt.</p>
        </>
      ),
    },
  ];

  return (
    <DocLayout
      label="Docs"
      title={`How ${SITE.brand.name} works`}
      summary={
        <p>
          Deposit HYPE between rounds. Each week the vault sells options on {st} on Elystrike and keeps the premiums. Withdraw between rounds in HYPE, or in HYPE and {st}.
        </p>
      }
      sections={sections}
    />
  );
}
