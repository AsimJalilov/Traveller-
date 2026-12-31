import { deserializeHeldVisas } from '@travelapp/core';
import type { PrismaClient } from '../generated/prisma/client';
import { decryptChatId, fieldCipher } from '../crypto';
import { exportDiscountCodes } from './discount-codes';
import { exportTravelTips } from './travel-tips';
import { exportLedgers } from './expenses';
import { exportRows as exportAdvisorRows } from './advisor';
import { exportHolidayReminders } from './holidays';
import { exportTravelMap } from './travel-map';
import { exportFlights } from './flights';
import { exportPlans } from './day-plan';

/**
 * Everything we hold about one user, as plain JSON (right of access / portability).
 * Left out on purpose: login-token hashes, lookup hashes and push endpoints (capability URLs
 * for a browser — only their count and dates are listed).
 */
export async function exportUserData(db: PrismaClient, userId: string, now = new Date()) {
  const user = await db.user.findUnique({
    where: { id: userId },
    include: {
      passports: true,
      savedSearches: true,
      priceAlerts: { include: { snapshots: { orderBy: { capturedAt: 'asc' } } } },
      reminders: true,
      trips: {
        include: {
          reminderLogs: { select: { kind: true, step: true, sentAt: true } },
          priceAlert: { include: { snapshots: { orderBy: { capturedAt: 'asc' } } } },
        },
      },
      affiliateClicks: { select: { provider: true, kind: true, targetUrl: true, createdAt: true } },
      pushSubscriptions: { select: { createdAt: true } },
      checklistProgress: {
        include: {
          item: { select: { checklist: { select: { destinationCode: true, groupCode: true } } } },
        },
      },
      visaApplications: {
        include: { reminderLogs: { select: { kind: true, step: true, sentAt: true } } },
      },
      slotWatches: true,
      slotReports: true,
      slotVotes: true,
      assistantQuestions: true,
      claims: { include: { events: true } },
      verifiedPhone: true,
      identity: true,
      tripPlans: { include: { requests: { select: { status: true, createdAt: true } } } },
      joinRequests: {
        include: {
          plan: { select: { destinationCode: true, city: true, startDate: true, endDate: true } },
        },
      },
      // Reports you made and members you blocked; reports about you stay with moderators.
      reportsMade: {
        select: {
          reason: true,
          details: true,
          status: true,
          createdAt: true,
          planId: true,
        },
      },
      blocksMade: { select: { createdAt: true, blocked: { select: { displayName: true } } } },
      buddySuspension: { select: { createdAt: true } },
      subscription: true,
      bookings: true,
      chatMessages: { select: { requestId: true, body: true, createdAt: true } },
      ratingsGiven: {
        select: {
          planId: true,
          stars: true,
          comment: true,
          createdAt: true,
          ratee: { select: { displayName: true } },
        },
      },
      // Ratings about you, without who gave them (as shown on your public profile).
      ratingsReceived: { select: { planId: true, stars: true, comment: true, createdAt: true } },
    },
  });
  if (!user) return null;
  const cipher = fieldCipher();
  const expenseLedgers = await exportLedgers(db, userId);
  const discountCodes = await exportDiscountCodes(db, userId);
  const travelTips = await exportTravelTips(db, userId);
  const travelMap = await exportTravelMap(db, userId);
  const flights = await exportFlights(db, userId);
  const dayPlan = await exportPlans(db, userId);
  const holidayReminders = await exportHolidayReminders(db, userId);
  const bestTimeQuestions = await exportAdvisorRows(db, userId);
  const strip = <T extends { userId?: string }>(rows: T[]) => rows.map(({ userId: _u, ...r }) => r);
  return {
    exportedAt: now.toISOString(),
    profile: {
      id: user.id,
      email: user.email,
      phone: user.phone,
      displayName: user.displayName,
      role: user.role,
      locale: user.locale,
      homeAirport: user.homeAirport,
      currency: user.currency,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    },
    // Expiry decrypted; reminder logs and set-at bookkeeping are left out.
    passports: user.passports.map((p) => ({
      id: p.id,
      countryCode: p.countryCode,
      isPrimary: p.isPrimary,
      createdAt: p.createdAt,
      expiresOn: cipher.decryptNullable(p.expiresOn),
      remindExpiry: p.remindExpiry,
    })),
    notifications: {
      telegramChatId: decryptChatId(user.telegramChatId),
      // Browsers and phone app devices (only the date; endpoints and tokens are left out).
      pushDevices: user.pushSubscriptions.map((p) => ({ createdAt: p.createdAt })),
    },
    savedSearches: strip(user.savedSearches),
    // Trip price watches are exported with their trip below.
    priceAlerts: strip(user.priceAlerts.filter((a) => a.tripId === null)).map(
      ({ snapshots, ...a }) => ({
        ...a,
        snapshots: snapshots.map(({ alertId: _a, ...s }) => s),
      }),
    ),
    reminders: strip(user.reminders),
    slotWatches: strip(user.slotWatches),
    slotReports: user.slotReports.map(({ reporterId: _r, ...r }) => r),
    slotVotes: strip(user.slotVotes),
    checklistProgress: user.checklistProgress.map((p) => ({
      itemId: p.itemId,
      destinationCode: p.item.checklist.destinationCode,
      groupCode: p.item.checklist.groupCode,
      checkedAt: p.checkedAt,
    })),
    // Visa application tracker: step dates and the appointment date only.
    visaApplications: strip(user.visaApplications).map(({ reminderLogs, ...a }) => ({
      ...a,
      appointmentDate: a.appointmentDate?.toISOString().slice(0, 10) ?? null,
      remindersSent: reminderLogs,
    })),
    assistantQuestions: strip(user.assistantQuestions),
    // Trip expense split: ledgers you own or joined (your descriptions; plain names only in
    // your own ledgers; invites without tokens or codes).
    expenseLedgers,
    // Endirim kodları: your codes (decrypted), reveals, claims, feedback and reports you made.
    discountCodes,
    travelTips,
    // Səyahət xəritəm: visited countries (decrypted) and the visibility / card options.
    visitedCountries: travelMap.visitedCountries,
    travelMapSettings: travelMap.travelMapSettings,
    // Canlı uçuş bildirişləri: tracked flights (decrypted) with the kinds of notices sent, and
    // airline-initiated changes on your bookings.
    trackedFlights: flights.trackedFlights,
    bookingChanges: flights.bookingChanges,
    // Gün-gün plan: items of your trips' plans and those you added on companions' trips
    // (title, place and note decrypted).
    dayPlanItems: dayPlan,
    // Bayram təqvimi: the reminder switch, chosen kinds and the messages sent.
    holidayReminders,
    // Ən ucuz vaxt: date, destination, kind and outcome of each AI call; never the question text.
    bestTimeQuestions,
    // Səfərlərim: notes decrypted; the hidden price watch with its checks; reminders sent.
    // Tranzit: the visa / residence country codes marked for the trip (decrypted), or null.
    trips: strip(user.trips).map(
      ({ priceAlert, reminderLogs, notes, transitHeldVisas, ...trip }) => ({
        ...trip,
        notes: cipher.decryptNullable(notes),
        transitHeldVisas: deserializeHeldVisas(cipher.decryptNullable(transitHeldVisas)),
        reminderLog: reminderLogs,
        priceWatch: priceAlert
          ? {
              active: priceAlert.active,
              origin: priceAlert.origin,
              destination: priceAlert.destination,
              currency: priceAlert.currency,
              lastPriceCents: priceAlert.lastPriceCents,
              lastNotifiedPriceCents: priceAlert.lastNotifiedPriceCents,
              lastNotifiedAt: priceAlert.lastNotifiedAt,
              notifyBuyAdvice: priceAlert.notifyBuyAdvice,
              buyAdviceState: priceAlert.buyAdviceState,
              buyAdviceNotifiedAt: priceAlert.buyAdviceNotifiedAt,
              snapshots: priceAlert.snapshots.map(({ alertId: _a, ...s }) => s),
            }
          : null,
      }),
    ),
    affiliateClicks: user.affiliateClicks,
    claims: strip(user.claims).map(({ events, ...c }) => ({
      ...c,
      passengerName: fieldCipher().decrypt(c.passengerName),
      bookingRef: fieldCipher().decrypt(c.bookingRef),
      payoutIban: fieldCipher().decryptNullable(c.payoutIban),
      signatureName: fieldCipher().decryptNullable(c.signatureName),
      events: events.map(({ claimId: _c, ...e }) => e),
    })),
    // Premium: no card data is ever stored, only the provider's subscription state.
    premium: user.subscription
      ? {
          provider: user.subscription.provider,
          period: user.subscription.period,
          status: user.subscription.status,
          currentPeriodEnd: user.subscription.currentPeriodEnd,
          cancelAtPeriodEnd: user.subscription.cancelAtPeriodEnd,
          since: user.subscription.createdAt,
        }
      : null,
    flightBookings: user.bookings.map((b) => ({
      provider: b.provider,
      testMode: b.testMode,
      bookingReference: cipher.decrypt(b.bookingRef),
      airline: b.airline,
      itinerary: b.itinerary,
      total: { cents: b.totalCents, currency: b.currency },
      passengers: JSON.parse(cipher.decrypt(b.passengers)) as unknown,
      contact: {
        email: cipher.decrypt(b.contactEmail),
        phone: cipher.decrypt(b.contactPhone),
      },
      createdAt: b.createdAt,
    })),
    travelBuddy: {
      verifiedPhone: user.verifiedPhone
        ? {
            phone: fieldCipher().decrypt(user.verifiedPhone.phone),
            verifiedAt: user.verifiedPhone.verifiedAt,
          }
        : null,
      // Only the outcome is stored; documents and selfies stay with the KYC provider.
      identityCheck: user.identity
        ? {
            provider: user.identity.provider,
            status: user.identity.status,
            over18: user.identity.over18,
            decidedAt: user.identity.decidedAt,
          }
        : null,
      // Others' names and messages are theirs: requests to your plans are listed by status only.
      tripPlans: user.tripPlans.map(({ ownerId: _o, requests, ...p }) => ({
        ...p,
        requests: requests.map((r) => ({ status: r.status, createdAt: r.createdAt })),
      })),
      joinRequests: user.joinRequests.map(({ requesterId: _r, ...r }) => r),
      reportsMade: user.reportsMade,
      blockedMembers: user.blocksMade.map((b) => ({
        displayName: b.blocked.displayName,
        blockedAt: b.createdAt,
      })),
      suspendedSince: user.buddySuspension?.createdAt ?? null,
      // Only your own messages; the other person's side of a chat is theirs.
      chatMessagesSent: user.chatMessages.map((m) => ({
        requestId: m.requestId,
        body: cipher.decrypt(m.body),
        createdAt: m.createdAt,
      })),
      ratingsGiven: user.ratingsGiven.map(({ ratee, ...r }) => ({
        ...r,
        member: ratee.displayName,
      })),
      ratingsReceived: user.ratingsReceived,
    },
  };
}
