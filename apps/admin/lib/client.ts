export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {

export async function call<T>(path: string, method: 'GET' | 'POST' = 'GET', body?: unknow