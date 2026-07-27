import SongEditor from "@/components/chart/SongEditor";

export default async function SongPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SongEditor songId={id} />;
}
