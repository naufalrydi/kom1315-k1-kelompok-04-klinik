import { NextResponse } from 'next/server';
import { logActivity, getClientIp } from '@/lib/audit';

export async function POST(request: Request) {
  const userId = request.headers.get('x-user-id');
  const role = request.headers.get('x-user-role');
  const username = request.headers.get('x-user-username');

  await logActivity({
    userId,
    username,
    role,
    action: 'LOGOUT',
    resource: 'Auth',
    ipAddress: getClientIp(request),
    status: 'SUCCESS',
    details: 'Pengguna keluar dari sistem',
  });
  
  const response = NextResponse.json(
    { success: true, message: 'Logout berhasil' },
    { status: 200 }
  );

  // Hapus cookie token dengan path yang sesuai
  response.cookies.set({
    name: 'token',
    value: '',
    path: '/',
    expires: new Date(0), // Set kedaluwarsa ke masa lalu
  });

  return response;
}