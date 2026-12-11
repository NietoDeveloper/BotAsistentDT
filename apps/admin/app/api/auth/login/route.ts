import { NextResponse, type NextRequest } from 'next/server';
import { API, setSession } from '@/lib/session';

export async function POST(req: NextRequest) {
  if (req