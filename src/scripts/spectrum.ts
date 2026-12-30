/**
 * The moving colour of the dot titles.
 *
 * Colours are mixed in OKLCH, where equal L looks equally bright to the eye. (In HSL,
 * yellow and cyan glare while blue looks dark at the same lightness.) The stops skip
 * yellow and run there and back, so the loop has no seam.
 */

/** Direction of travel in degrees: 0 = right, 90 = down, 180 = left, 270 = up. */
const ANGLE = 20;
/** Pixels per second. */
const SPEED = 150;
/** The sheen is a soft band that travels the same way, a little faster. */
const SHEEN_SPEED = 260;
const SHEEN_GAP = 1500;

/** [chroma, hue]: teal, blue, violet, pink, coral. */
const STOPS = [[0.11, 185], [0.19, 262], [0.2, 300], [0.2, 350], [0.18, 388]];
/** Lightness, and how far the sheen shifts it: deeper on white, brighter on black. */
const LIGHT = { l: 0.58, sheen: -0.08 };
const DARK = { l: 0.73, sheen: 0.09 };

const STEPS = 240;
const LEVELS = 8;

function toRgb(l: number, c: number, h: number): number[] {
	const a = c * Math.cos((h * Math.PI) / 180);
	const b = c * Math.sin((h * Math.PI) / 180);
	const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
	const linear = [
		4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
		-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
		-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
	];
	// Outside what a screen can show: ease off the saturation, keep the lightness.
	if (c > 0.01 && linear.some((v) => v < -0.0005 || v > 1.0005)) return toRgb(l, c - 0.005, h);
	return linear.map((v) => {
		const x = Math.min(1, Math.max(0, v));
		return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
	});
}

function buildTable({ l, sheen }: typeof LIGHT) {
	return Array.from({ length: LEVELS }, (_, level) =>
		Array.from({ length: STEPS }, (_, i) => {
			const t = i / STEPS;
			const at = (t < 0.5 ? t * 2 : 2 - t * 2) * (STOPS.length - 1);
			const from = Math.min(Math.floor(at), STOPS.length - 2);
			const f = at - from;
			const [c0, h0] = STOPS[from];
			const [c1, h1] = STOPS[from + 1];
			const lift = (sheen * level) / (LEVELS - 1);
			return `rgb(${toRgb(l + lift, c0 + (c1 - c0) * f, h0 + (h1 - h0) * f)})`;
		}),
	);
}

const tables = { light: buildTable(LIGHT), dark: buildTable(DARK) };
const DX = Math.cos((ANGLE * Math.PI) / 180);
const DY = Math.sin((ANGLE * Math.PI) / 180);

/** 0–1: how much of the sheen is over this point. */
export function sheenAt(x: number, y: number, time: number) {
	const wave = Math.cos(((x * DX + y * DY - time * SHEEN_SPEED) / SHEEN_GAP) * Math.PI * 2);
	return Math.max(0, wave) ** 6;
}

export function colourAt(x: number, y: number, time: number, sheen: number, dark: boolean, viewport: number) {
	const length = Math.min(1700, Math.max(700, viewport * 1.2));
	// Minus time, so the pattern moves towards ANGLE.
	const phase = (x * DX + y * DY - time * SPEED) / length;
	const step = Math.floor((phase - Math.floor(phase)) * STEPS) % STEPS;
	const level = Math.round(Math.min(1, sheen) * (LEVELS - 1));
	return tables[dark ? 'dark' : 'light'][level][step];
}
