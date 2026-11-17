import { mkdir, writeFile, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { ExpenseError } from './model.mjs';
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export function attachmentType(bytes) {
  if (bytes.subarray(0, 5).toString() === '%PDF-') return { mime: 'application/pdf', extension: 'pdf' };
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return { mime: 'image/jpeg', extension: 'jpg' };
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { mime: 'image/png', extension: 'png' };
  if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') return { mime: 'image/webp', extension: 'webp' };
  if (['GIF87a', 'GIF89a'].includes(bytes.subarray(0, 6).toString())) return { mime: 'image/gif', extension: 'gif' };
  if (bytes.subarray(0, 2).toString() === 'BM') return { mime: 'image/bmp', extension: 'bmp' };
  if (['49492a00', '4d4d002a'].includes(bytes.subarray(0, 4).toString('hex'))) return { mime: 'image/tiff', extension: 'tif' };
  if (bytes.length >= 16 && bytes.subarray(4, 8).toString() === 'ftyp') {
    const end = Math.min(bytes.readUInt32BE(0), bytes.length, 256), brands = [bytes.subarray(8, 12).toString()];
    for (let offset = 16; offset + 4 <= end; offset += 4) brands.push(bytes.subarray(offset, offset + 4).toString());
    if (brands.some(brand => ['avif', 'avis'].includes(brand))) return { mime: 'image/avif', extension: 'avif' };
    if (brands.some(brand => ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs'].includes(brand))) return { mime: 'image/heic', extension: 'heic' };
    if (brands.some(brand => ['mif1', 'msf1'].includes(brand))) return { mime: 'image/heif', extension: 'heif' };
  }
  // Unknown formats are stored as opaque downloads, never rendered as active content.
  return { mime: 'application/octet-stream', extension: 'bin' };
}
export function uploadDirectory() {
  const directory = path.resolve(process.env.EXPENSE_UPLOAD_DIR || '.data/expense-attachments');
  const publicDirectory = path.resolve('public');
  if (directory === publicDirectory || directory.startsWith(publicDirectory + path.sep)) throw Error('EXPENSE_UPLOAD_DIR debe estar fuera de public.');
  if (process.env.NODE_ENV === 'production' && !path.isAbsolute(process.env.EXPENSE_UPLOAD_DIR || '')) throw Error('Configurá EXPENSE_UPLOAD_DIR con una ruta absoluta persistente.');
  return directory;
}
export async function saveAttachment(file) {
  if (!file) return null;
  if (!file.size) throw new ExpenseError('El archivo está vacío. Elegí otro adjunto.');
  if (file.size > MAX_ATTACHMENT_BYTES) throw new ExpenseError('El adjunto no puede superar los 10 MB.', 413);
  const bytes = Buffer.from(await file.arrayBuffer()), type = attachmentType(bytes);
  const key = randomUUID() + '.' + type.extension;
  await mkdir(uploadDirectory(), { recursive: true, mode: 0o700 });
  await writeFile(path.join(uploadDirectory(), key), bytes, { flag: 'wx', mode: 0o600 });
  return { key, name: String(file.name).replace(/[\x00-\x1f\\/]/g, '_').slice(0, 160) || ('comprobante.' + type.extension), size: bytes.length, mime: type.mime };
}
function attachmentPath(attachment) {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(pdf|jpg|png|webp|gif|bmp|tif|avif|heic|heif|bin)$/.test(attachment?.key || '')) throw new ExpenseError('Adjunto inválido.', 404);
  return path.join(uploadDirectory(), attachment.key);
}
export const readAttachment = attachment => readFile(attachmentPath(attachment));
export const removeAttachment = attachment => unlink(attachmentPath(attachment));
export async function limitedFormData(req) {
  const maximum = MAX_ATTACHMENT_BYTES + 128 * 1024;
  if (Number(req.headers.get('content-length')) > maximum) throw new ExpenseError('La solicitud supera el tamaño permitido.', 413);
  const reader = req.body?.getReader();
  if (!reader) throw new ExpenseError('Solicitud vacía.');
  const parts = []; let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.length;
      if (size > maximum) { await reader.cancel(); throw new ExpenseError('La solicitud supera el tamaño permitido.', 413); }
      parts.push(value);
    }
    return await new Request(req.url, { method: 'POST', headers: { 'content-type': req.headers.get('content-type') || '' }, body: Buffer.concat(parts) }).formData();
  } catch (error) { if (error instanceof ExpenseError) throw error; throw new ExpenseError('Formulario inválido.'); }
  finally { reader.releaseLock(); }
}
