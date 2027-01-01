import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyButton } from "@/components/copy-button";
import { demos } from "@/components/demos";
import { getItem, items, readSources } from "@/lib/registry";

export const dynamicParams = false;

export function generateStaticParams() {
  return items.map(({ name }) => ({ name }));
}

export async function generateMetadata({
  params,
}: PageProps<"/components/[name]">): Promise<Metadata> {
  const item = getItem((await params).name);
  return { title: item?.title, description: item?.description };
}

export default async function ComponentPage({
  params,
}: PageProps<"/components/[name]">) {
  const { name } = await params;
  const item = getItem(name);
  const Demo = demos[name];
  if (!item || !Demo) notFound();

  const sources = await readSources(item.files);
  const command = `npx shadcn@latest add gwevans/midthought-ui/${name}`;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-12 px-6 py-12">
      <header className="flex flex-col gap-3">
        <Link
          href="/"
          className="mb-6 self-start text-sm text-muted-foreground hover:text-foreground"
        >
          All components
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">{item.title}</h1>
        <p className="text-lg text-muted-foreground">{item.description}</p>
      </header>

      <section aria-label="Playground" className="overflow-hidden rounded-xl border p-6 sm:p-8">
        <Demo />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Install</h2>
        <div className="flex items-center gap-3">
          <code className="min-w-0 flex-1 overflow-x-auto rounded-md bg-muted px-3 py-2 font-mono text-sm whitespace-nowrap [scrollbar-width:none]">
            {command}
          </code>
          <CopyButton value={command} label="Copy install command" />
        </div>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="text-lg font-medium">Code</h2>
        {sources.map((source) => (
          <div key={source.name} className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-sm">{source.name}</h3>
              <CopyButton value={source.code} label={`Copy ${source.name}`} />
            </div>
            <pre className="max-h-96 overflow-auto rounded-lg bg-muted p-4 font-mono text-sm leading-relaxed [scrollbar-width:thin]">
              <code>{source.code}</code>
            </pre>
          </div>
        ))}
      </section>
    </main>
  );
}
