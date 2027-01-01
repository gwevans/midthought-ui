import Link from "next/link";
import { items } from "@/lib/registry";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-12 px-6 py-20">
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">Midthought UI</h1>
        <p className="text-lg text-muted-foreground">
          React components for AI agents and streaming text.
        </p>
      </header>
      <ul className="-mx-4 flex flex-col">
        {items.map((item) => (
          <li key={item.name}>
            <Link
              href={`/components/${item.name}`}
              className="group flex items-center justify-between gap-6 rounded-lg p-4 transition-colors hover:bg-muted"
            >
              <span className="flex flex-col gap-1">
                <span className="font-medium">{item.title}</span>
                <span className="text-muted-foreground">
                  {item.description}
                </span>
              </span>
              <svg
                aria-hidden
                viewBox="0 0 16 16"
                className="size-4 shrink-0 fill-none stroke-current stroke-[1.5] text-muted-foreground group-hover:text-foreground"
              >
                <path d="m6 3.5 4.5 4.5L6 12.5" />
              </svg>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
