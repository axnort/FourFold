import { CardRoomApp } from '@/room/CardRoomApp';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const params = await searchParams;
  return <CardRoomApp initialRoomCode={params.code} />;
}
