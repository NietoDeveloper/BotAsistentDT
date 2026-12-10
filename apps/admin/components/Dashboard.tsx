'use client';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, call } from '@/lib/client';

interface Version { version: number; status: 'draft' | 'active' | 'archived'; note: string; createdBy: string; createdAt: string; activatedAt: string | null; config: unknown }
interface SkillRow { id: string; name: string; description: string; version: string; permissions: string[]; enabled: boolean }
type Tab = 'config' | 'versions' | 'skills';

const b
