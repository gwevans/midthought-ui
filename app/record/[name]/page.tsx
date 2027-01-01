import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { recordings } from "@/components/demos";

export const dynamicParams = false;
export const metadata: Metadata = { robots: { index: false } };

export function generateStaticParams() {
  return Object.keys(recordings).map((name) => ({ name }));
}

export default async function RecordPage({
  params,
}: PageProps<"/record/[name]">) {
  const Recording = recordings[(await params).name];
  if (!Recording) notFound();

  return (
    <main className="flex h-dvh items-center justify-center overflow-hidden p-12">
      <Recording />
    </main>
  );
}
