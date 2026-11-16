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
    return new Response(await readAttachment(attachment), { headers: {
      'Content-Type': attachment.mime,
      'Content-Disposition': `attachment; filename="comprobante.${attachment.mime === 'application/pdf' ? 'pdf' : attachment.mime === 'image/png' ? 'png' : attachment.mime === 'image/webp' ? 'webp' : 'jpg'}"`,
      'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    } });
  } catch (error) { return expenseFailure(error); }
}
