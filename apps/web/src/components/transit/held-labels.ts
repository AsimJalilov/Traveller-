/** Held-visa chip labels; plain module so server pages can build them (the chips are client). */
export interface HeldValue {
  visas: string[];
  residence: string[];
  none: boolean;
}

export interface HeldLabels {
  visas: string;
  residence: string;
  none: string;
  names: Record<string, string>;
}

export const heldLabelsOf = (
  t: { visas: string; residence: string; none: string; EEA: string },
  visaNames: Record<string, string>,
): HeldLabels => ({
  visas: t.visas,
  residence: t.residence,
  none: t.none,
  names: { ...visaNames, EEA: t.EEA },
});
