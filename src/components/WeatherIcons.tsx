import React from 'react';
import { Cloud, CloudLightning, CloudRain, CloudSun, Moon, Sun } from 'lucide-react';

export function WeatherConditionIcon({
  iconCode,
  dayOrNight = 'D',
  className = 'w-5 h-5',
}: {
  iconCode: number | null | undefined;
  dayOrNight?: 'D' | 'N' | null;
  className?: string;
}) {
  // TWC icon codes: 4 = Thunderstorms, 38 = Scattered/PM T-Storms, 47 = Scattered T-Storms Night
  // 11 = Showers, 45 = Showers Night
  if (iconCode === 4 || iconCode === 38 || iconCode === 47) {
    return <CloudLightning className={`${className} text-amber-600 dark:text-amber-400`} aria-hidden="true" />;
  }
  if (iconCode === 11 || iconCode === 12 || iconCode === 39 || iconCode === 40 || iconCode === 45) {
    return <CloudRain className={`${className} text-sky-600 dark:text-sky-400`} aria-hidden="true" />;
  }
  if (iconCode === 26 || iconCode === 27 || iconCode === 28) {
    return <Cloud className={`${className} text-slate-500 dark:text-slate-400`} aria-hidden="true" />;
  }
  if (dayOrNight === 'N') {
    return <Moon className={`${className} text-indigo-500 dark:text-indigo-400`} aria-hidden="true" />;
  }
  if (iconCode === 30 || iconCode === 34) {
    return <CloudSun className={`${className} text-amber-500 dark:text-amber-400`} aria-hidden="true" />;
  }
  return <Sun className={`${className} text-amber-500 dark:text-amber-400`} aria-hidden="true" />;
}

/**
 * Calibrated astronomical Moon Phase SVG based on lunar day (0-29.53)
 */
export function MoonPhaseGlyph({
  phaseDay,
  size = 44,
}: {
  phaseDay: number;
  size?: number;
}) {
  const synodic = 29.53;
  const normalized = ((phaseDay % synodic) + synodic) % synodic;
  const phase = normalized / synodic; // 0 = New, 0.25 = First Quarter, 0.5 = Full, 0.75 = Last Quarter
  const r = 18;
  const cx = 22;
  const cy = 22;

  // Compute terminator x-radius for elliptical shadow boundary
  const cosPhase = Math.cos(phase * 2 * Math.PI);
  const rx = Math.abs(cosPhase) * r;

  // Lit side: waxing (0..0.5) lights right hemisphere; waning (0.5..1) lights left hemisphere
  const isWaxing = phase < 0.5;
  const sweepOuter = isWaxing ? 1 : 0;
  // Determine inner ellipse sweep based on crescent vs gibbous
  const isGibbous = phase > 0.25 && phase < 0.75;
  const sweepInner = isWaxing ? (isGibbous ? 1 : 0) : isGibbous ? 0 : 1;

  const isNewMoon = phase < 0.03 || phase > 0.97;
  const isFullMoon = Math.abs(phase - 0.5) < 0.03;

  const litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${sweepOuter} ${cx} ${cy + r} A ${rx} ${r} 0 0 ${sweepInner} ${cx} ${cy - r} Z`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      className="shrink-0"
      aria-label={`Fase bulan hari ke-${phaseDay}`}
    >
      <circle
        cx={cx}
        cy={cy}
        r={r}
        className="fill-slate-800 dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700"
        strokeWidth="1.25"
      />
      {isFullMoon ? (
        <circle cx={cx} cy={cy} r={r - 0.5} className="fill-amber-100 dark:fill-amber-200" />
      ) : !isNewMoon ? (
        <path d={litPath} className="fill-amber-100 dark:fill-amber-200" />
      ) : null}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        className="stroke-slate-300 dark:stroke-slate-700"
        strokeWidth="1"
      />
    </svg>
  );
}

/**
 * Calibrated directional wind arrow pointing in the direction the wind comes FROM (meteorological standard)
 * rotated by `degrees`.
 */
export function WindDirectionArrow({
  degrees,
  className = 'w-4 h-4',
}: {
  degrees: number | null | undefined;
  className?: string;
}) {
  const angle = degrees ?? 0;
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${className} shrink-0 text-sky-600 dark:text-sky-400`}
      style={{ transform: `rotate(${angle}deg)` }}
      aria-hidden="true"
    >
      <path
        d="M12 3L16.5 19L12 15.5L7.5 19L12 3Z"
        fill="currentColor"
      />
    </svg>
  );
}
