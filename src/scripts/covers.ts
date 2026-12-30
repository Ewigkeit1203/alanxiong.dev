/** Dot-display programs that illustrate projects. Same contract as the ones in panels.ts. */
import type { Program } from './panels';

const inside = (x: number, y: number, cx: number, cy: number, rx: number, ry: number, turn = 0) => {
	const c = Math.cos(turn), s = Math.sin(turn);
	const dx = x - cx, dy = y - cy;
	return ((dx * c + dy * s) / rx) ** 2 + ((dy * c - dx * s) / ry) ** 2 < 1;
};

/** Runs `shade` for every cell, in coordinates where the short side spans -1 to 1. */
const each = (
	cols: number, rows: number, out: Float32Array,
	shade: (x: number, y: number) => number,
) => {
	const half = Math.min(cols, rows) / 2;
	for (let j = 0; j < rows; j++) {
		for (let i = 0; i < cols; i++) {
			out[j * cols + i] = shade((i + 0.5 - cols / 2) / half, (j + 0.5 - rows / 2) / half);
		}
	}
};

/** A whale, bobbing. Its eye follows the pointer. */
export const whale: Program = ({ cols, rows, out }) => {
	const half = Math.min(cols, rows) / 2;
	const look = { x: 0, y: 0 };
	return (t, p) => {
		const px = p.on ? (p.x - cols / 2) / half : -1;
		const py = p.on ? (p.y - rows / 2) / half : 0;
		const bob = Math.sin(t * 1.3) * 0.05;
		const flick = Math.sin(t * 2.1) * 0.12;
		const away = Math.hypot(px + 0.5, py - 0.08) || 1;
		look.x += (((px + 0.5) / away) * 0.05 - look.x) * 0.15;
		look.y += (((py - 0.08) / away) * 0.05 - look.y) * 0.15;
		const blink = t % 4.2 < 0.16;
		each(cols, rows, out, (x0, y0) => {
			const x = x0 * 1.18 + 0.14;
			const y = (y0 - bob) * 1.18;
			if (!blink && inside(x, y, -0.45, 0.1, 0.12, 0.12)) {
				return inside(x, y, -0.45 + look.x, 0.1 + look.y, 0.062, 0.062) ? 1 : 0.04;
			}
			const body = inside(x, y, -0.12, 0.18, 0.68, 0.42);
			const tail = inside(x, y, 0.55, 0.02, 0.3, 0.13, -0.75);
			const flukes = inside(x, y, 0.62, -0.3 + flick * 0.4, 0.21, 0.09, 0.5)
				|| inside(x, y, 0.89, -0.24 + flick * 0.4, 0.21, 0.09, -0.6);
			if (body && y > 0.3 + 0.1 * Math.cos(x * 2.4)) return Math.sin(x * 26) > 0 ? 0.42 : 0.2;
			if (body || tail || flukes) return 0.92;
			// Spout: drops thrown up and out from the blowhole.
			for (let i = 0; i < 9; i++) {
				const life = (t * 0.55 + i / 9) % 1;
				const side = ((i % 3) - 1) * 0.3;
				if (inside(x, y, -0.2 + side * life, -0.26 - 1.35 * life + 1.15 * life * life, 0.05, 0.05)) return 0.75 * (1 - life);
			}
			const sea = 0.66 + 0.05 * Math.sin(x * 5 + t * 1.6) + 0.03 * Math.sin(x * 9 - t);
			if (y0 > sea) return 0.3 + 0.16 * Math.sin(x * 7 + y0 * 14 - t * 2);
			return 0;
		});
	};
};

/** Prerequisites unlocking left to right. The pointer moves the frontier. */
export const graph: Program = ({ cols, rows, out }) => {
	const layers = [2, 3, 4, 3, 2];
	const nodes: { x: number; y: number; layer: number }[] = [];
	layers.forEach((count, layer) => {
		for (let i = 0; i < count; i++) {
			nodes.push({
				x: cols * (0.1 + (0.8 * layer) / (layers.length - 1)),
				y: rows * (0.5 + (i - (count - 1) / 2) * 0.23),
				layer,
			});
		}
	});
	const edges = nodes.flatMap((a) =>
		nodes
			.filter((b) => b.layer === a.layer + 1 && Math.abs(b.y - a.y) < rows * 0.24)
			.map((b) => ({ a, b })),
	);
	const wire = new Uint8Array(cols * rows);
	const node = new Uint8Array(cols * rows);
	const size = Math.max(1.6, Math.min(cols, rows) * 0.065);
	for (const { a, b } of edges) {
		const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
		for (let i = 0; i <= n; i++) {
			wire[Math.floor(a.y + ((b.y - a.y) * i) / n) * cols + Math.floor(a.x + ((b.x - a.x) * i) / n)] = 1;
		}
	}
	for (let y = 0; y < rows; y++) {
		for (let x = 0; x < cols; x++) {
			if (nodes.some((n) => Math.hypot(x + 0.5 - n.x, y + 0.5 - n.y) < size)) node[y * cols + x] = 1;
		}
	}
	let front = 0;
	return (t, p) => {
		const auto = Math.min(1.12, ((t * 0.17) % 1) * 1.35) * cols;
		front += ((p.on ? p.x : auto) - front) * 0.09;
		for (let y = 0; y < rows; y++) {
			for (let x = 0; x < cols; x++) {
				const i = y * cols + x;
				const open = x < front;
				const edge = Math.max(0, 1 - Math.abs(x - front) / 4);
				out[i] = node[i] ? (open ? 0.95 : 0.28) : wire[i] ? (open ? 0.34 : 0.12) + edge * 0.5 : 0;
			}
		}
	};
};

/** A bowl of soup. The pointer pushes the steam around. */
export const soup: Program = ({ cols, rows, out }) => {
	const half = Math.min(cols, rows) / 2;
	let draught = 0;
	return (t, p) => {
		draught += ((p.on ? (p.x - cols / 2) / half : 0) - draught) * 0.06;
		each(cols, rows, out, (x, y) => {
			if (inside(x, y, 0, 0.16, 0.76, 0.15)) {
				if (!inside(x, y, 0, 0.16, 0.66, 0.095)) return 1;
				return 0.32 + 0.22 * Math.sin(Math.hypot(x, (y - 0.16) * 5) * 14 - t * 2.4);
			}
			if (y > 0.16 && inside(x, y, 0, 0.16, 0.74, 0.62)) return 0.88 - 0.4 * Math.max(0, x);
			if (y > 0.7 && y < 0.86 && Math.abs(x) < 0.3) return 0.6;
			if (y < 0.05) {
				const rise = (0.05 - y) / 1.05;
				for (let i = -1; i <= 1; i++) {
					const cx = i * 0.34 + Math.sin(rise * 5 + i * 1.7 - t * 1.9) * 0.1 + draught * rise * rise * 0.8;
					const d = Math.abs(x - cx) / 0.09;
					if (d < 1) return (1 - d * d) * (1 - rise) * (0.55 + 0.35 * Math.sin(rise * 11 - t * 3 + i));
				}
			}
			return 0;
		});
	};
};

/** A face inside a detector frame. The pointer sets its mood: left is sad, right is happy. */
export const face: Program = ({ cols, rows, out }) => {
	const half = Math.min(cols, rows) / 2;
	let mood = 1;
	const look = { x: 0, y: 0 };
	return (t, p) => {
		const px = p.on ? (p.x - cols / 2) / half : 0;
		const py = p.on ? (p.y - rows / 2) / half : 0;
		const target = p.on ? Math.max(-1, Math.min(1, px * 1.4)) : [1, -0.8, 0.1, 0.8][Math.floor(t / 2.2) % 4];
		mood += (target - mood) * 0.08;
		look.x += (Math.max(-1, Math.min(1, px)) * 0.07 - look.x) * 0.12;
		look.y += (Math.max(-1, Math.min(1, py)) * 0.07 - look.y) * 0.12;
		const blink = t % 3.7 < 0.14;
		const scan = ((t * 0.35) % 1) * 2.2 - 1.1;
		each(cols, rows, out, (x, y) => {
			const ax = Math.abs(x), ay = Math.abs(y);
			// Corner brackets.
			if (Math.max(ax, ay) > 0.84 && Math.max(ax, ay) < 0.92 && Math.min(ax, ay) > 0.6) return 1;
			const r = Math.hypot(x, y);
			if (r > 0.7) return 0;
			if (r > 0.62) return 0.9;
			const ex = ax - 0.25 - look.x * Math.sign(x), ey = y + 0.16 - look.y;
			if (blink ? Math.abs(ey) < 0.03 && Math.abs(ex) < 0.09 : inside(ex, ey, 0, 0, 0.075, 0.12)) return 1;
			const mx = x - look.x, curve = 0.27 + mood * (0.09 - mx * mx * 1.5) + look.y;
			if (Math.abs(mx) < 0.33 && Math.abs(y - curve) < 0.05) return 1;
			return Math.abs(y - scan) < 0.06 ? 0.42 : 0.12;
		});
	};
};

/** 5×7 digits, row by row. */
const DIGITS = [
	'',
	'00100 01100 00100 00100 00100 00100 01110',
	'01110 10001 00001 00010 00100 01000 11111',
	'11110 00001 00001 01110 00001 00001 11110',
	'00010 00110 01010 10010 11111 00010 00010',
	'11111 10000 11110 00001 00001 10001 01110',
	'01110 10000 11110 10001 10001 10001 01110',
	'11111 00001 00010 00100 01000 01000 01000',
	'01110 10001 10001 01110 10001 10001 01110',
	'01110 10001 10001 01111 00001 00001 01110',
].map((d) => d.replaceAll(' ', ''));

/** One box of a sudoku. Cells keep swapping; the pointer picks one out. */
export const sudoku: Program = ({ cols, rows, out }) => {
	const box = [5, 3, 8, 1, 9, 2, 7, 4, 6];
	const cell = Math.floor((Math.min(cols, rows) - 1) / 3);
	const side = cell * 3 + 1;
	const left = Math.floor((cols - side) / 2);
	const top = Math.floor((rows - side) / 2);
	let next = 1.5;
	let hot: number[] = [];
	return (t, p) => {
		if (t > next) {
			next = t + 1.5;
			const a = Math.floor(Math.random() * 9);
			const b = (a + 1 + Math.floor(Math.random() * 8)) % 9;
			[box[a], box[b]] = [box[b], box[a]];
			hot = [a, b];
		}
		const cx = Math.floor((p.x - left) / cell), cy = Math.floor((p.y - top) / cell);
		const picked = p.on && cx >= 0 && cx < 3 && cy >= 0 && cy < 3 ? cy * 3 + cx : -1;
		out.fill(0);
		for (let y = 0; y < side; y++) {
			for (let x = 0; x < side; x++) {
				const i = (top + y) * cols + left + x;
				if (x % cell === 0 || y % cell === 0) {
					out[i] = x % (side - 1) === 0 || y % (side - 1) === 0 ? 0.6 : 0.22;
					continue;
				}
				const c = Math.floor(y / cell) * 3 + Math.floor(x / cell);
				const gx = (x % cell) - Math.ceil((cell - 5) / 2);
				const gy = (y % cell) - Math.ceil((cell - 7) / 2);
				const ink = gx >= 0 && gx < 5 && gy >= 0 && gy < 7 && DIGITS[box[c]][gy * 5 + gx] === '1';
				if (ink) out[i] = c === picked || hot.includes(c) ? 1 : 0.68;
				else if (c === picked) out[i] = 0.14;
			}
		}
	};
};
