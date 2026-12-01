# Wheelhouse ($WHEEL)

A HYPE vault on **Elysium mainnet** (chain 99901) that sells options on a tokenized stock every week, on
[Elystrike](https://elystrike.fun), and keeps the premiums.

The vault runs the wheel on wNVDAx:
- while it holds HYPE it sells **cash-secured puts**: if wNVDAx stays above the strike the put expires and the vault
  keeps the premium; if the buyer exercises, the vault buys wNVDAx at the strike;
- while it holds wNVDAx it sells **covered calls** on it: if exercised, the stock is sold at the strike and the vault is
  back in HYPE.

Elystrike settles physically, so no price feed can move the vault's funds.

| Folder | What's in it |
|---|---|
| `contracts/` | Foundry: `WheelhouseVault`, tests against the real Elystrike desk and a real Uniswap v4 pool, deploy script |
| `web/` | Next.js site (vault dashboard, deposit/withdraw, the current round, history, docs) and `scripts/round.ts`, the manager's tool |

## The vault contract

- **Rounds.** The manager starts a round, writes options (every one expires by the round's end), and anyone can close the
  round once its options have expired. Rounds last at most 30 days (7 by default) and are followed by a guaranteed exit
  window (at least 12 hours; 24 by default).
- **Deposits and withdrawals** open between rounds. Shares are priced **in kind**: your share of the HYPE and of any
  wNVDAx the vault holds, so nothing is valued with a price. `depositHype` buys the stock part through the HYPE / wNVDAx
  v4 pool first; `withdrawToHype` sells it. The first deposit locks 1,000 wei of shares forever (no share-price inflation).
- **Guardrails on the manager.** It can only write and cancel the vault's options. Put strikes must be at or below the
  pool price (a band of up to 10% can be allowed), call strikes at or above it; premiums have a minimum share of the strike
  value; at most 30 options a round.
- **Fee.** When a round closes, `perfFeeBps` (at most 20%) of that round's net premiums goes to `feeRecipient` (later
  the $WHEEL buyback vault). Nothing is taken from deposits. If the recipient refuses the payment, the round still closes
  and the fee stays with depositors.
- **Owner** (use a multisig): sets the manager, the fee recipient and the settings, within the hard caps above. It has no
  way to move depositors' funds.

What the manager is trusted with: choosing sensible strikes and premiums. The contract keeps strikes near the pool price
when they're written; it cannot judge whether a premium is fair.

## Tests

```bash
cd contracts && npm install && forge test        # 18 tests
cd ../web && npm install && npm run typecheck && npm run build
```

`contracts/script/local/LocalScenario.s.sol` deploys the whole setup (pool, Elystrike desk, vault) on a local anvil chain
(`--chain-id 99901`) for trying the site and `npm run round` end to end.

## Launch runbook

1. **Deploy and verify the vault** (it can go out before $WHEEL launches):
   ```bash
   cd contracts
   cp deploy.env.example deploy.env          # fill OWNER (multisig), MANAGER, FEE_RECIPIENT
   set -a; . ./deploy.env; set +a
   forge script script/Deploy.s.sol --rpc-url elysium --broadcast --account deployer
   ```
   The script refuses to deploy unless the HYPE / stock pool exists and Elystrike lists the stock.
2. **Fill in `web/src/config/site.ts`**: `addresses.vault`, `addresses.vaultDeployBlock`, the site URL and links.
3. **Put the site online** (Vercel, root directory `web`).
4. **Run rounds** with the manager wallet, from `web/`:
   ```bash
   npm run round -- status
   npm run round -- start
   npm run round -- put --size 20 --strike 2.2 --premium 0.6 --days 6
   npm run round -- end
   ```
5. **After $WHEEL launches on Montra:** deploy a buyback-and-burn vault for its pool and point `feeRecipient` at it.
