import { prisma } from '@/lib/prisma';

export interface LogActivityParams {
  userId?: string | null;
  username?: string | null;
  role?: string | null;
  action: string;
  resource?: string;
  ipAddress?: string | null;
  status: 'SUCCESS' | 'FAILED';
  details?: string;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return request.headers.get('x-real-ip') || 'unknown';
}

export async function logActivity(params: LogActivityParams): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.userId ?? null,
        username: params.username ?? null,
        role: params.role ?? null,
        action: params.action,
        resource: params.resource ?? null,
        ipAddress: params.ipAddress ?? null,
        status: params.status,
        details: params.details ?? null,
      },
    });
  } catch (error) {
    console.error('[AuditLog] Gagal mencatat aktivitas:', error);
  }
}