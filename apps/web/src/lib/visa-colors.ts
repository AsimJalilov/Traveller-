import type { VisaType } from '@travelapp/core';

/** Shared by the map (client) and legend (server) — must not live in a 'use client' module. */
export const VISA_FILL: Record<VisaType, string> = {
  visa_free: 'var(--color-visa-free)',
  visa_on_arrival: 'var(--color-visa-arrival)',
  eta: 'var(--color-visa-eta)',
  evisa: 'var(--color-visa-evisa)',
  visa_required: 'var(--color-visa-required)',
};
