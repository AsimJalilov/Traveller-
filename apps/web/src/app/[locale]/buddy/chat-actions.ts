'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { REQUEST_LIMITS, parseForm, type FieldErrors } from '@travelapp/core';
import { chatMessageSchema, ratingInputSchema } from '@travelapp/core/buddy';
import { ChatError, chatRepo, getPrisma } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import { withinLimit } from '@/lib/rate-limit';

export type ChatFormState = { errors?: FieldErrors; sentAt?: number } | null;

const localeOf = (form: FormData) => {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
};

async function signedIn(locale: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/buddy/mine`)}`);
  return user;
}

export async function sendChatAction(_prev: ChatFormState, form: FormData): Promise<ChatFormState> {
  const locale = localeOf(form);
  const user = await signedIn(locale);
  const requestId = String(form.get('requestId') ?? '');
  const parsed = parseForm(chatMessageSchema, { body: String(form.get('body') ?? '') });
  if (!parsed.ok) return { errors: parsed.errors };
  if (!(await withinLimit(REQUEST_LIMITS.chatMessage, user.id)))
    return { errors: { _form: 'chatLimit' } };
  try {
    await chatRepo.sendMessage(getPrisma(), requestId, user.id, parsed.data.body);
  } catch (error) {
    if (error instanceof ChatError) return { errors: { _form: 'closed' } };
    throw error;
  }
  revalidatePath(`/[locale]/buddy/chat/[requestId]`, 'page');
  return { sentAt: Date.now() };
}

export type RatingFormState = { errors?: FieldErrors } | null;

export async function rateAction(_prev: RatingFormState, form: FormData): Promise<RatingFormState> {
  const locale = localeOf(form);
  const user = await signedIn(locale);
  const planId = String(form.get('planId') ?? '');
  const parsed = parseForm(ratingInputSchema, {
    stars: String(form.get('stars') ?? ''),
    comment: String(form.get('comment') ?? ''),
  });
  if (!parsed.ok) return { errors: parsed.errors };
  try {
    await chatRepo.rateMember(
      getPrisma(),
      planId,
      user.id,
      String(form.get('rateeId') ?? ''),
      parsed.data,
    );
  } catch (error) {
    if (error instanceof ChatError) return { errors: { _form: `rating.${error.code}` } };
    throw error;
  }
  revalidatePath('/[locale]/buddy', 'layout');
  redirect(`/${locale}/buddy/plans/${planId}?toast=rated`);
}
