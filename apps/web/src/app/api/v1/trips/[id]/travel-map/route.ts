import { NextResponse } from 'next/server';
import { getPrisma, travelMapRepo, type TripAnswer } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';
import { travelMapErrorResponse, travelMapOff } from '@/lib/travel-map/api';

type Ctx = RouteContext<'/api/v1/trips/[id]/travel-map'>;
const ANSWERS = new Set<TripAnswer>(['add', 'dismiss', 'extend']);

/**
 * Answer to "Səyahət xəritənizə əlavə edək?" for an ended trip: `{ answer: "add" | "dismiss" |
 * "extend" }`. 404 not the user's trip; 409 `trip_not_ended` / `already_answered`. Nothing is
 * ever marked without this call.
 */
export async function POST(req: Request, ctx: Ctx) {
  const off = travelMapOff();
  if (off) return off;
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const answer = (await apiBody(req))?.answer;
  if (typeof answer !== 'string' || !ANSWERS.has(answer as TripAnswer))
    return apiError('answer_invalid', 400);
  try {
    return apiJson(
      await travelMapRepo.answerTrip(
        getPrisma(),
        user.id,
        (await ctx.params).id,
        answer as TripAnswer,
        {
          homeCode: user.passports[0]?.countryCode ?? null,
        },
      ),
    );
  } catch (e) {
    return travelMapErrorResponse(e);
  }
}
