export const MAX_HISTORY = 1200;
export const ALL_CHART_POINTS = MAX_HISTORY;

export function formatValue(value: number | undefined | null, digits = 2): string {
  if (value === undefined || value === null || !Number.isFinite(value)) {
    return "--";
  }
  return value.toFixed(digits);
}

export function formatCadenceVelocity(strokeRate: number, strokeLengthCalibration: number | null): string {
  if (!strokeLengthCalibration || strokeLengthCalibration <= 0) {
    return "Calibrate";
  }
  const velocity = (strokeRate * strokeLengthCalibration) / 60;
  return formatValue(velocity, 2);
}
