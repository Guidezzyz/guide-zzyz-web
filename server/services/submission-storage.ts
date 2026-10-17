import { createReadStream, existsSync, mkdirSync, promises as fs } from 'fs';
import { basename, extname, isAbsolute, join, resolve, sep } from 'path';

export const ALLOWED_SUBMISSION_EXTENSIONS = new Set(['.zip', '.rar', '.7z', '.tar', '.gz']);

const configuredDirectory = process.env.SUBMISSION_UPLOAD_DIR?.trim() || join('local', 'submissions');
export const submissionDirectory = resolve(
  isAbsolute(configuredDirectory) ? configuredDirectory : join(process.cwd(), configuredDirectory),
);

const configuredMaxSize = Number(process.env.SUBMISSION_MAX_SIZE_MB || 50);
export const submissionMaxBytes = (Number.isFinite(configuredMaxSize) && configuredMaxSize > 0 ? configuredMaxSize : 50) * 1024 * 1024;

export function ensureSubmissionDirectory(): void {
  mkdirSync(submissionDirectory, { recursive: true });
}

export function submissionExtension(fileName: string): string {
  return extname(fileName).toLowerCase();
}

export function resolveSubmissionPath(storageKey: string): string | null {
  if (!storageKey || basename(storageKey) !== storageKey) return null;
  const candidate = resolve(submissionDirectory, storageKey);
  if (!candidate.startsWith(`${submissionDirectory}${sep}`)) return null;
  return candidate;
}

export async function removeSubmissionFile(storageKey: string | undefined): Promise<void> {
  if (!storageKey) return;
  const filePath = resolveSubmissionPath(storageKey);
  if (!filePath) return;
  await fs.unlink(filePath).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
  });
}

export async function hasValidArchiveSignature(filePath: string, extension: string): Promise<boolean> {
  const handle = await fs.open(filePath, 'r');
  try {
    const header = Buffer.alloc(512);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    const data = header.subarray(0, bytesRead);
    if (extension === '.zip') return data.length >= 4 && data[0] === 0x50 && data[1] === 0x4b && [0x03, 0x05, 0x07].includes(data[2]) && [0x04, 0x06, 0x08].includes(data[3]);
    if (extension === '.rar') return data.subarray(0, 6).equals(Buffer.from([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07]));
    if (extension === '.7z') return data.subarray(0, 6).equals(Buffer.from([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]));
    if (extension === '.gz') return data.length >= 2 && data[0] === 0x1f && data[1] === 0x8b;
    if (extension === '.tar') return data.length >= 262 && data.subarray(257, 262).toString('ascii') === 'ustar';
    return false;
  } finally {
    await handle.close();
  }
}

export function submissionFileExists(storageKey: string): boolean {
  const filePath = resolveSubmissionPath(storageKey);
  return Boolean(filePath && existsSync(filePath));
}

export function openSubmissionStream(storageKey: string) {
  const filePath = resolveSubmissionPath(storageKey);
  return filePath ? createReadStream(filePath) : null;
}
