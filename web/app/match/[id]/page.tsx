import LiveMatch from "@/components/LiveMatch";

export default function MatchPage({ params }: { params: { id: string } }) {
  return <LiveMatch id={params.id} />;
}
