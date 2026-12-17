import {getCachedVenueHours} from '@/app/lib/publicVenueHours';

export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    return Response.json({hours: await getCachedVenueHours()}, {headers: {'Cache-Control': 'no-store'}});
  } catch {
    return Response.json({error: 'No se pudieron cargar los horarios.'}, {status: 503, headers: {'Cache-Control': 'no-store'}});
  }
}
