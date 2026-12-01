import type { ReactNode } from "react";
import { Footer } from "./footer";
import { Header } from "./header";

export type DocSection = { id: string; title: string; body: ReactNode };

/** Docs, Terms and Privacy: a title, an optional summary, a table of contents and numbered sections. */
export function DocLayout({ label, title, sub, summary, sections }: { label: string; title: string; sub?: string; summary?: ReactNode; sections: DocSection[] }) {
  return (
    <div>
      <Header />
      <main className="mx-auto max-w-[1240px] px-4 pb-16 sm:px-6">
        <section className="py-10 sm:py-12">
          <span className="label !text-sea">{label}</span>
          <h1 className="mt-3 text-[32px] font-semibold tracking-tight sm:text-[42px]">{title}</h1>
          {sub && <p className="num mt-2 text-[12px] text-muted">{sub}</p>}
          {summary && <div className="panel mt-6 max-w-[860px] p-5 text-[14.5px] leading-relaxed text-soft">{summary}</div>}
        </section>
        <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
          <nav className="lg:sticky lg:top-28 lg:self-start">
            <span className="label">Contents</span>
            <ol className="mt-3 space-y-1.5 border-l border-line pl-3">
              {sections.map((s, i) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="num flex gap-2 text-[12px] text-muted hover:text-text">
                    <span className="text-dim">{String(i + 1).padStart(2, "0")}</span>
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <article className="min-w-0 max-w-[820px]">
            {sections.map((s, i) => (
              <section key={s.id} id={s.id} className="scroll-mt-28 border-t border-line py-6 first:border-t-0 first:pt-0">
                <h2 className="flex items-baseline gap-3 text-[19px] font-semibold tracking-tight">
                  <span className="num text-[12px] text-sea">{String(i + 1).padStart(2, "0")}</span>
                  {s.title}
                </h2>
                <div className="doc mt-3 space-y-3 text-[14.5px] leading-relaxed text-soft">{s.body}</div>
              </section>
            ))}
          </article>
        </div>
      </main>
      <Footer />
    </div>
  );
}

/** A bullet list in the docs style. */
export function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="space-y-1.5">
      {items.map((x, i) => (
        <li key={i} className="flex gap-2.5">
          <span className="num text-sea">›</span>
          <span>{x}</span>
        </li>
      ))}
    </ul>
  );
}

/** A command or code line. */
export function Code({ children }: { children: ReactNode }) {
  return <pre className="num overflow-x-auto border border-line bg-panel-2 px-3.5 py-2.5 text-[12.5px] text-text">{children}</pre>;
}
