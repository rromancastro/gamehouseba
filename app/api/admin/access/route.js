import { getAdminAuth } from '@/app/lib/firebaseAdmin';
import { adminIdentity, adminPermissions } from '@/app/lib/adminPermissions.mjs';
export async function GET(req) {
  try {
    const header = req.headers.get('authorization') || '';
    if (!header.startsWith('Bearer ')) throw Error();
    const user = await getAdminAuth().verifyIdToken(header.slice(7), true);
    return Response.json({ identity: adminIdentity(user.email, process.env.EXPENSE_DANIELA_EMAIL), permissions: adminPermissions(user.email, process.env.EXPENSE_DANIELA_EMAIL) }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch { return Response.json({ error: 'Sesión inválida.' }, { status: 401 }); }
}
