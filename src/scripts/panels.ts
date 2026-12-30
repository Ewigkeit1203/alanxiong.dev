/** Small dot-matrix displays. Each program only decides how bright every cell is (0–1). */
import { PALETTE } from '../consts';
import { face, graph, soup, sudoku, whale } from './covers';
import { isDark, onTheme } from './theme';

interface Grid {
	cols: number;
	rows: number;
	/** Brightness per cell, row-major. */
	out: Float32Array;
}

interface Pointer {
	/** In cells. */
	x: number;
	y: number;
	on: boolean;
}

export type Program = (grid: Grid) => (time: number, pointer: Pointer) => void;

/** Conway's Game of Life. The pointer draws live cells. */
const life: Program = ({ cols, rows, out }) => {
	const n = cols * rows;
	let cells = new Uint8Array(n);
	const seed = () => cells.forEach((_, i) => (cells[i] = Math.random() < 0.3 ? 1 : 0));
	seed();
	let next = 0;
	let gen = 0;
	return (t, p) => {
		if (p.on) {
			for (let i = 0; i < 3; i++) {
				const x = Math.floor(p.x + (Math.random() - 0.5) * 4);
				const y = Math.floor(p.y + (Math.random() - 0.5) * 4);
				if (x >= 0 && x < cols && y >= 0 && y < rows) cells[y * cols + x] = 1;
			}
		}
		if (t >= next) {
			next = t + 0.13;
			const to = new Uint8Array(n);
			let alive = 0;
			for (let y = 0; y < rows; y++) {
				for (let x = 0; x < cols; x++) {
					let sum = 0;
					for (let dy = -1; dy <= 1; dy++) {
						for (let dx = -1; dx <= 1; dx++) {
							if (dx || dy) sum += cells[((y + dy + rows) % rows) * cols + ((x + dx + cols) % cols)];
						}
					}
					const i = y * cols + x;
					to[i] = sum === 3 || (sum === 2 && cells[i]) ? 1 : 0;
					alive += to[i];
				}
			}
			cells = to;
			// Reseed once the board has burned out or gone stale.
			if (++gen > 420 || alive < n * 0.03) {
				gen = 0;
				seed();
			}
		}
		for (let i = 0; i < n; i++) out[i] = cells[i];
	};
};

/** Two-source wave interference. The pointer moves one of the sources. */
const waves: Program = ({ cols, rows, out }) => {
	const a = { x: cols * 0.3, y: rows * 0.35 };
	return (t, p) => {
		const tx = p.on ? p.x : cols * (0.5 + 0.28 * Math.cos(t * 0.31));
		const ty = p.on ? p.y : rows * (0.5 + 0.3 * Math.sin(t * 0.43));
		a.x += (tx - a.x) * 0.08;
		a.y += (ty - a.y) * 0.08;
		const bx = cols * 0.72;
		const by = rows * 0.7;
		for (let y = 0; y < rows; y++) {
			for (let x = 0; x < cols; x++) {
				const d1 = Math.hypot(x - a.x, y - a.y);
				const d2 = Math.hypot(x - bx, y - by);
				const v = (Math.sin(d1 * 0.75 - t * 3.2) + Math.sin(d2 * 0.75 - t * 3.2)) / 4 + 0.5;
				out[y * cols + x] = v * v;
			}
		}
	};
};

/** A spinning, shaded torus (after a1k0n's donut.c). The pointer tilts it. */
const torus: Program = ({ cols, rows, out }) => {
	const depth = new Float32Array(cols * rows);
	const scale = Math.min(cols, rows) * 0.86;
	let a = 0.6;
	let b = 0;
	let lastT = 0;
	return (t, p) => {
		const dt = Math.min(t - lastT, 0.05);
		lastT = t;
		if (p.on) {
			a += ((p.y / rows) * 3.1 - a) * 0.07;
			b += ((p.x / cols) * 3.1 - b) * 0.07;
		} else {
			a += dt * 0.6;
			b += dt * 0.35;
		}
		out.fill(0);
		depth.fill(0);
		const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
		for (let th = 0; th < 6.283; th += 0.13) {
			const ct = Math.cos(th), st = Math.sin(th);
			for (let ph = 0; ph < 6.283; ph += 0.05) {
				const cp = Math.cos(ph), sp = Math.sin(ph);
				const cx = 2 + ct;
				const x = cx * (cb * cp + sa * sb * sp) - st * ca * sb;
				const y = cx * (sb * cp - sa * cb * sp) + st * ca * cb;
				const z = 1 / (6.5 + ca * cx * sp + st * sa);
				const px = Math.round(cols / 2 + scale * z * x);
				const py = Math.round(rows / 2 - scale * z * y);
				if (px < 0 || px >= cols || py < 0 || py >= rows) continue;
				const i = py * cols + px;
				if (z <= depth[i]) continue;
				depth[i] = z;
				const light = cp * ct * sb - ca * ct * sp - sa * st + cb * (ca * st - ct * sa * sp);
				out[i] = 0.16 + 0.84 * Math.max(0, light / 1.42);
			}
		}
	};
};

/** Rule 30, printed line by line. The pointer flips bits in the newest row. */
const rule: Program = ({ cols, rows, out }) => {
	const lines: Uint8Array[] = Array.from({ length: rows }, () => new Uint8Array(cols));
	lines[rows - 1][cols >> 1] = 1;
	const advance = () => {
		const prev = lines[rows - 1];
		const line = lines.shift()!;
		for (let x = 0; x < cols; x++) {
			const l = prev[(x - 1 + cols) % cols], c = prev[x], r = prev[(x + 1) % cols];
			line[x] = l ^ (c | r);
		}
		lines.push(line);
	};
	for (let i = 0; i < rows * 0.7; i++) advance();
	let next = 0;
	return (t, p) => {
		if (t >= next) {
			next = t + 0.16;
			if (p.on) lines[rows - 1][Math.max(0, Math.min(cols - 1, Math.floor(p.x)))] ^= 1;
			advance();
		}
		for (let y = 0; y < rows; y++) {
			// Older lines fade towards the top.
			const age = 0.3 + 0.7 * (y / rows);
			for (let x = 0; x < cols; x++) out[y * cols + x] = lines[y][x] * age;
		}
	};
};

/** A turning planet, lit from wherever the pointer is. */
const planet: Program = ({ cols, rows, out }) => {
	const R = rows * 0.42;
	const light = { x: -0.6, y: -0.5, z: 0.6 };
	return (t, p) => {
		let lx = Math.cos(t * 0.35), ly = -0.45, lz = 0.35 + 0.5 * Math.sin(t * 0.35);
		if (p.on) {
			lx = (p.x - cols / 2) / R;
			ly = (p.y - rows / 2) / R;
			lz = 0.8;
		}
		const len = Math.hypot(lx, ly, lz) || 1;
		light.x += (lx / len - light.x) * 0.08;
		light.y += (ly / len - light.y) * 0.08;
		light.z += (lz / len - light.z) * 0.08;
		for (let y = 0; y < rows; y++) {
			for (let x = 0; x < cols; x++) {
				const nx = (x + 0.5 - cols / 2) / R;
				const ny = (y + 0.5 - rows / 2) / R;
				const d = nx * nx + ny * ny;
				let v = 0;
				if (d < 1) {
					const nz = Math.sqrt(1 - d);
					const lon = Math.atan2(nx, nz) + t * 0.25;
					const land = Math.sin(lon * 3 + Math.sin(ny * 4) * 1.4) + Math.sin(ny * 6 + Math.sin(lon * 2) * 1.8);
					const lit = Math.max(0, nx * light.x + ny * light.y + nz * light.z);
					v = 0.1 + lit * (land > 0.15 ? 0.95 : 0.45);
				} else {
					// Tilted ring, hidden where it passes behind the planet.
					const ring = Math.hypot(nx, (ny - nx * 0.22) * 4.2);
					if (ring > 1.45 && ring < 2.1) {
						v = 0.22 + 0.3 * (0.5 + 0.5 * Math.sin(Math.atan2(ny * 4.2, nx) * 3 - t * 1.2));
					}
				}
				out[y * cols + x] = v;
			}
		}
	};
};

const programs: Record<string, Program> = {
	life, waves, torus, rule, planet, whale, graph, soup, face, sudoku,
};

function mount(canvas: HTMLCanvasElement): () => void {
	const ctx = canvas.getContext('2d');
	const host = canvas.parentElement;
	if (!ctx || !host) return () => {};

	const chosen = () => programs[canvas.dataset.program ?? ''] ?? life;
	const chosenHue = () => PALETTE[Number(canvas.dataset.hue ?? 0) % PALETTE.length].split(',').map(Number);
	const hue = chosenHue();
	/** Bigger displays get bigger dots, so pictures keep about the same resolution. */
	let gap = 9;
	const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
	const pointer: Pointer = { x: 0, y: 0, on: false };
	let grid: Grid = { cols: 0, rows: 0, out: new Float32Array() };
	let shown = new Float32Array();
	let run: ReturnType<Program> = () => {};
	let ox = 0, oy = 0, width = 0, height = 0;
	let raf = 0, last = 0, time = 0;
	let visible = false;

	function draw() {
		ctx!.clearRect(0, 0, width, height);
		const { cols, rows, out } = grid;
		const still = reduced.matches;
		const size = gap / 9;
		chosenHue().forEach((v, i) => (hue[i] += (v - hue[i]) * (still ? 1 : 0.1)));
		const off = new Path2D();
		const on = new Path2D();
		for (let y = 0; y < rows; y++) {
			for (let x = 0; x < cols; x++) {
				const i = y * cols + x;
				// Cells switch on faster than they fade, like phosphor.
				const v = (shown[i] += (out[i] - shown[i]) * (still ? 1 : out[i] > shown[i] ? 0.3 : 0.12));
				const path = v > 0.07 ? on : off;
				const r = (0.9 + v * 3) * size;
				const px = ox + x * gap;
				const py = oy + y * gap;
				path.moveTo(px + r, py);
				path.arc(px, py, r, 0, 6.2832);
			}
		}
		ctx!.fillStyle = isDark() ? 'rgba(78,85,102,0.5)' : 'rgba(176,182,194,0.5)';
		ctx!.fill(off);
		ctx!.fillStyle = `rgb(${hue.map(Math.round)})`;
		ctx!.fill(on);
	}

	function frame(now: number) {
		raf = 0;
		time += Math.min((now - last) / 1000, 0.05);
		last = now;
		run(time, pointer);
		draw();
		wake();
	}

	function wake() {
		if (raf || !visible || reduced.matches) return;
		if (!last) last = performance.now();
		raf = requestAnimationFrame(frame);
	}

	function resize() {
		width = host!.clientWidth;
		height = host!.clientHeight;
		if (!width || !height) return;
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
		gap = Math.max(6.5, Math.min(width, height) / 36);
		const cols = Math.floor((width - 28) / gap);
		const rows = Math.floor((height - 28) / gap);
		ox = (width - (cols - 1) * gap) / 2;
		oy = (height - (rows - 1) * gap) / 2;
		if (cols !== grid.cols || rows !== grid.rows) {
			grid = { cols, rows, out: new Float32Array(cols * rows) };
			shown = new Float32Array(cols * rows);
			run = chosen()(grid);
		}
		run(time, pointer);
		draw();
	}

	const move = (e: PointerEvent) => {
		const b = canvas.getBoundingClientRect();
		pointer.x = (e.clientX - b.left - ox) / gap;
		pointer.y = (e.clientY - b.top - oy) / gap;
		pointer.on = true;
	};
	const leave = () => (pointer.on = false);
	const motion = () => {
		last = 0;
		wake();
	};
	host.addEventListener('pointermove', move, { passive: true });
	host.addEventListener('pointerleave', leave);
	host.addEventListener('pointercancel', leave);
	reduced.addEventListener('change', motion);

	// Changing data-program redraws the display in place, dot by dot.
	const swaps = new MutationObserver(() => {
		if (!grid.cols) return;
		run = chosen()(grid);
		if (reduced.matches) {
			run(time, pointer);
			draw();
		}
	});
	swaps.observe(canvas, { attributeFilter: ['data-program'] });
	const offTheme = onTheme(draw);
	const sizes = new ResizeObserver(resize);
	sizes.observe(host);
	const views = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		if (visible) motion();
		else {
			cancelAnimationFrame(raf);
			raf = 0;
		}
	});
	views.observe(host);

	return () => {
		visible = false;
		cancelAnimationFrame(raf);
		swaps.disconnect();
		offTheme();
		sizes.disconnect();
		views.disconnect();
		reduced.removeEventListener('change', motion);
	};
}

let cleanups: (() => void)[] = [];

export function mountPanels() {
	cleanups.forEach((stop) => stop());
	cleanups = [...document.querySelectorAll<HTMLCanvasElement>('canvas[data-program]')].map(mount);
}
