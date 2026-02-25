import { MatchDesk } from '@/components/match/match-desk'

export default async function MatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ side?: 'white' | 'black' | 'spectator' }>
}) {
  const { id } = await params
  const { side } = await searchParams

  return <MatchDesk matchId={id} initialSide={side} />
}
