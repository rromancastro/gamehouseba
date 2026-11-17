import { expenseIdentity, expenseFailure } from '@/app/lib/expenses/auth';
import { ExpenseError } from '@/app/lib/expenses/model.mjs';
import { findExpense } from '@/app/lib/expenses/repository.mjs';
import { readAttachment } from '@/app/lib/expenses/files.mjs';
export const runtime = 'nodejs';
export async function GET(req, context) {
  try {
    const identity = await expenseIdentity(req);
    const expense = await findExpense((await context.params).id, { identity });
    const attachment = new URL(req.url).searchParams.get('kind') === 'payment' ? expense.payment?.receipt : expense.attachment;
    if (!attachment) throw new ExpenseError('Sin adjunto.', 404);
    const filename = encodeURIComponent(attachment.name || 'comprobante').replace(/['()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase());
    return new Response(await readAttachment(attachment), { headers: {
      'Content-Type': attachment.mime,
      'Content-Disposition': `attachment; filename="comprobante"; filename*=UTF-8''${filename}`,
      'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    } });
  } catch (error) { return expenseFailure(error); }
}
