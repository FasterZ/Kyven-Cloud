const integerGrouping = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
  useGrouping: true,
});

/** Format integer minor units without converting money to floating point. */
export function formatMinor(minorUnits: number, currency: string) {
  if (!Number.isSafeInteger(minorUnits) || minorUnits < 0)
    throw new RangeError(
      "Expected a non-negative safe integer amount in minor units.",
    );
  const exact = BigInt(minorUnits);
  const whole = integerGrouping.format(Number(exact / 100n));
  const fraction = (exact % 100n).toString().padStart(2, "0");
  return `${currency} ${whole}.${fraction}`;
}
