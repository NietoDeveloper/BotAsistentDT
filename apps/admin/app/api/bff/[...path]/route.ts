import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { API, setSession } from '@/lib/session';

/** BFF: reenvía SO