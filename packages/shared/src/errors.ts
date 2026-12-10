/** Error de dominio con código estable y status HTTP. Nunca expone detalles internos. */
export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 400,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
export const notFound = (what: string) => new AppError('not_found', `${what} no encontrado`, 404);
export const unauthorized = (msg = 'No autorizado') => new AppError('unauthorized', msg, 401);
export const forbidden = (msg = 'Sin permisos') => new AppError('forbidden', msg, 403);
