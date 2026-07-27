import LineupBuilder from "@/components/lineup/LineupBuilder";

export default async function LineupPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <LineupBuilder lineupId={id} />;
}
