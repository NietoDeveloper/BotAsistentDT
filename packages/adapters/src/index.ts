import type { Channel, ChatRequest, ChatResponse } from '@maria/shared';

/** Mensaje normalizado: todo canal lo convierte a esto antes de entrar al core. */
export interface InboundMessage {
  text: string;
  channel: Channel;
  locale: string;
  mode?: string;
  orgId: string;
  userId: string;
  sessionId: string;
}

export interface ChannelAdapter<TIn, TOut> {
  readonly channel: Channel;
  toInbound(raw: TIn, ctx: { sessionId: string; orgId?: string; externalUserId?: string }): InboundMessage;
  toOutbound(res: ChatResponse): TOut;
}

/** Canal web / widget / API pública (anónimo por sesión). */
export const webAdapter: ChannelAdapter<ChatRequest, { reply: string; sessionId: string }> = {
  channel: 'web',
  toInbound: (raw, ctx) => ({
    text: raw.message,
    channel: raw.channel,
    locale: raw.locale,
    mode: raw.mode,
    orgId: ctx.orgId ?? 'softwaredt',
    userId: ctx.externalUserId ?? `anon:${ctx.sessionId}`,
    sessionId: ctx.sessionId,
  }),
  toOutbound: (res) => ({ reply: res.reply, sessionId: res.sessionId }),
};
// WhatsApp / Telegram: implementar ChannelAdapter y montar un webhook firmado en apps/api (v1.1).
