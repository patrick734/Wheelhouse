import type { ReactNode } from "react";

export function Section({ id, index, title, right, children }: { id: string; index: string; title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="panel scroll-mt-20">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <h2 className="flex items-baseline gap-3">
          <span className="num text-[11px] text-sea">{index}</span>
          <span className="label !text-[11px] !text-soft">{title}</span>
        </h2>
        {right}
      </header>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: ReactNode; accent?: "gold" | "sea" }) {
  const color = accent === "gold" ? "text-gold" : accent === "sea" ? "text-sea" : "text-text";
  return (
    <div className="min-w-0 border border-line bg-panel-2 px-3.5 py-3">
      <div className="label">{label}</div>
      <div className={`num mt-1.5 truncate text-[17px] font-semibold leading-tight sm:text-[22px] ${color}`}>{value}</div>
      {sub && <div className="num mt-1 truncate text-[11.5px] text-muted">{sub}</div>}
    </div>
  );
}

export function Ext({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={`text-sea underline-offset-4 hover:underline ${className}`}>
      {children}
    </a>
  );
}
