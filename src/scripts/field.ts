/**
 * The dot field: one fixed canvas that survives page navigation.
 *
 * - "Field" dots form the background grid. They lean away from the pointer and carry ripples.
 * - "Glyph" dots spell out the page's <h1 data-dots>. On navigation the same dots
 *   travel to the next page's title.
 */
import { PALETTE } from '../consts';
import { colourAt, sheenAt } from './spectrum';
import { isDark, onTheme } from './theme';

const GAP = 26;
const FIELD_R = 1.7;
const POINTER_R = 150;
const STEP = 1 / 120;
const RIPPLE_SPEED = 760;
const RIPPLE_LIFE = 1.7;
const RIPPLE_WIDTH = 70;
const REST_LIGHT = [176, 182, 194];
const REST_DARK = [78, 85, 102];
const HUES = PALETTE.map((c) => c.split(',').map(Number));

interface Dot {
	/** Home position: viewport space for field dots, document space for glyph dots. */
	hx: number;
	hy: number;
	x: number;
	y: number;
	vx: number;
	vy: number;
	r: number;
	/** Target radius; glyph dots with 0 are on their way out. */
	tr: number;
	/** 0 = at rest, 1 = fully excited (travelling, or near the pointer or a ripple). */
	mix: number;
	hue: number;
	/** Seconds to wait before heading for a new home. */
	wait: number;
}

interface Ripple {
	x: number;
	y: number;
	age: number;
}

interface Box {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

export function startField(canvas: HTMLCanvasElement) {
	const ctx = canvas.getContext('2d');
	if (!ctx) return;

	const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
	const pointer = { x: 0, y: 0, vx: 0, vy: 0, on: false };
	let field: Dot[] = [];
	let glyphs: Dot[] = [];
	let ripples: Ripple[] = [];
	let quiet: Box[] = [];
	let width = 0;
	let height = 0;
	let scroll = window.scrollY;
	let time = 0;
	let last = 0;
	let debt = 0;
	let raf = 0;
	let layoutId = 0;
	let titleKey = '';
	let dark = isDark();

	const makeDot = (x: number, y: number, hue: number): Dot => ({
		hx: x, hy: y, x, y, vx: 0, vy: 0, r: 0, tr: FIELD_R, mix: 0, hue, wait: 0,
	});

	function resize() {
		const w = document.documentElement.clientWidth;
		const h = window.innerHeight;
		if (w === width && h === height) return;
		width = w;
		height = h;
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		canvas.style.width = `${width}px`;
		canvas.style.height = `${height}px`;
		ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

		const cols = Math.ceil(width / GAP) + 1;
		const rows = Math.ceil(height / GAP) + 1;
		const ox = (width - (cols - 1) * GAP) / 2;
		const oy = (height - (rows - 1) * GAP) / 2;
		const seeded = field.length > 0;
		field = [];
		for (let row = 0; row < rows; row++) {
			for (let col = 0; col < cols; col++) {
				const dot = makeDot(ox + col * GAP, oy + row * GAP, (row + col) % HUES.length);
				if (seeded) dot.r = FIELD_R;
				field.push(dot);
			}
		}
	}

	/** Turn the title's real, laid-out text into halftone dot positions (document space). */
	function sampleTitle(h1: HTMLElement) {
		const style = getComputedStyle(h1);
		const size = parseFloat(style.fontSize);
		const box = h1.getBoundingClientRect();
		const pad = Math.ceil(size * 0.2);
		const w = Math.ceil(box.width) + pad * 2;
		const h = Math.ceil(box.height) + pad * 2;
		const off = document.createElement('canvas');
		off.width = w;
		off.height = h;
		const o = off.getContext('2d', { willReadFrequently: true });
		if (!o) return [];
		o.font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
		const ascent = o.measureText('x').fontBoundingBoxAscent;

		const pitch = Math.max(3.2, size / 27);
		const points: { x: number; y: number; r: number; hue: number }[] = [];
		const walker = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT);
		const range = document.createRange();
		let letter = 0;

		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const text = node.textContent ?? '';
			for (let i = 0; i < text.length; i++) {
				if (!text[i].trim()) continue;
				range.setStart(node, i);
				range.setEnd(node, i + 1);
				const rect = range.getBoundingClientRect();
				o.clearRect(0, 0, w, h);
				o.fillText(text[i], rect.left - box.left + pad, rect.top - box.top + pad + ascent);
				const data = o.getImageData(0, 0, w, h).data;

				const x0 = Math.max(0, Math.floor((rect.left - box.left + pad) / pitch) - 1);
				const x1 = Math.ceil((rect.right - box.left + pad) / pitch) + 1;
				for (let gy = 0; (gy + 1) * pitch < h; gy++) {
					for (let gx = x0; gx < x1 && (gx + 1) * pitch < w; gx++) {
						let sum = 0;
						let n = 0;
						for (let y = Math.floor(gy * pitch); y < (gy + 1) * pitch; y++) {
							for (let x = Math.floor(gx * pitch); x < (gx + 1) * pitch; x++) {
								sum += data[(y * w + x) * 4 + 3];
								n++;
							}
						}
						const cover = sum / n / 255;
						if (cover < 0.22) continue;
						points.push({
							x: box.left - pad + (gx + 0.5) * pitch,
							y: box.top - pad + (gy + 0.5) * pitch + window.scrollY,
							r: pitch * 0.45 * Math.sqrt(cover),
							hue: letter % HUES.length,
						});
					}
				}
				letter++;
			}
		}
		return points.sort((a, b) => a.x - b.x);
	}

	function setTitle(h1: HTMLElement | null) {
		const key = h1 ? `${location.pathname}|${h1.textContent}` : '';
		const isNew = key !== titleKey;
		titleKey = key;
		const points = h1 ? sampleTitle(h1) : [];
		const live = glyphs.filter((d) => d.tr > 0).sort((a, b) => a.x - b.x);
		const next: Dot[] = [];
		const used = new Set<Dot>();

		points.forEach((p, i) => {
			let dot: Dot;
			if (live.length === 0) {
				// First load: condense out of the background grid.
				dot = makeDot(
					Math.round((p.x + (Math.random() - 0.5) * 420) / GAP) * GAP,
					Math.round((p.y + (Math.random() - 0.5) * 420) / GAP) * GAP,
					p.hue,
				);
				dot.r = FIELD_R;
			} else {
				const from = live[Math.floor((i * live.length) / points.length)];
				// A longer title needs more dots than we have, so some split in two.
				dot = used.has(from) ? { ...from } : from;
				used.add(from);
			}
			if (isNew) {
				dot.mix = 1;
				dot.wait = (p.x / Math.max(width, 1)) * 0.28 + Math.random() * 0.12;
			}
			dot.hx = p.x;
			dot.hy = p.y;
			dot.tr = p.r;
			dot.hue = p.hue;
			next.push(dot);
		});

		// Dots the new title doesn't need drift off and shrink away.
		const kept = new Set(next);
		for (const dot of glyphs) {
			if (kept.has(dot)) continue;
			if (dot.tr > 0) {
				dot.hx = dot.x + (Math.random() - 0.5) * 260;
				dot.hy = dot.y + (Math.random() - 0.2) * 260;
				dot.wait = 0;
			}
			dot.tr = 0;
			next.push(dot);
		}
		glyphs = next;
		if (h1) h1.dataset.live = '';
	}

	/** Background dots recede behind anything marked data-quiet, so text stays readable. */
	function measureQuiet() {
		quiet = [...document.querySelectorAll('[data-quiet]')].map((el) => {
			const b = el.getBoundingClientRect();
			return { left: b.left - 18, right: b.right + 18, top: b.top - 14, bottom: b.bottom + 14 };
		});
		for (const dot of field) {
			const hidden = quiet.some(
				(b) => dot.hx > b.left && dot.hx < b.right && dot.hy > b.top && dot.hy < b.bottom,
			);
			dot.tr = hidden ? 0 : FIELD_R;
		}
	}

	/** Text can rewrap after layout (late fonts, narrow windows) and move the title. */
	let settled = false;
	const shifts = new ResizeObserver(() => {
		if (settled) layout();
		settled = true;
	});
	function watchText() {
		settled = false;
		shifts.disconnect();
		document.querySelectorAll('[data-quiet]').forEach((el) => shifts.observe(el));
	}

	async function layout() {
		const id = ++layoutId;
		const h1 = document.querySelector<HTMLElement>('h1[data-dots]');
		if (h1) {
			const s = getComputedStyle(h1);
			await document.fonts.load(`${s.fontWeight} 40px ${s.fontFamily}`).catch(() => {});
			if (id !== layoutId) return;
		}
		resize();
		scroll = window.scrollY;
		measureQuiet();
		setTitle(h1);
		if (reduced.matches) settle();
		wake();
	}

	/** Reduced motion: put everything in its final place. */
	function settle() {
		glyphs = glyphs.filter((d) => d.tr > 0);
		for (const d of [...field, ...glyphs]) {
			d.x = d.hx;
			d.y = d.hy;
			d.vx = d.vy = d.mix = d.wait = 0;
			d.r = d.tr;
		}
	}

	function simulate(dot: Dot, isGlyph: boolean) {
		const sy = isGlyph ? scroll : 0;
		if (dot.wait > 0) dot.wait -= STEP;
		else {
			const k = isGlyph ? 85 : 120;
			dot.vx += (dot.hx - dot.x) * k * STEP;
			dot.vy += (dot.hy - dot.y) * k * STEP;
		}

		let heat = 0;
		if (isGlyph) {
			// Excited while travelling, calm on arrival.
			const away = Math.abs(dot.hx - dot.x) + Math.abs(dot.hy - dot.y);
			heat = Math.min(1, Math.max(0, away - 4) / 40);
		}
		if (pointer.on) {
			const dx = dot.x - pointer.x;
			const dy = dot.y - sy - pointer.y;
			const reach = isGlyph ? 105 : POINTER_R;
			const d2 = dx * dx + dy * dy;
			if (d2 < reach * reach) {
				const d = Math.sqrt(d2) || 1;
				const t = 1 - d / reach;
				const f = t * t * (3 - 2 * t);
				heat = Math.max(heat, f);
				const push = (isGlyph ? 2600 : 1500) * f;
				dot.vx += ((dx / d) * push + pointer.vx * f * 2.2) * STEP;
				dot.vy += ((dy / d) * push + pointer.vy * f * 2.2) * STEP;
			}
		}

		for (const rip of ripples) {
			const dx = dot.x - rip.x;
			const dy = dot.y - sy - rip.y;
			const d = Math.sqrt(dx * dx + dy * dy) || 1;
			const off = Math.abs(d - rip.age * RIPPLE_SPEED);
			if (off < RIPPLE_WIDTH) {
				const fade = 1 - rip.age / RIPPLE_LIFE;
				const f = (1 - off / RIPPLE_WIDTH) * fade * fade;
				heat = Math.max(heat, f * 1.3);
				dot.vx += (dx / d) * f * 2200 * STEP;
				dot.vy += (dy / d) * f * 2200 * STEP;
			}
		}

		const damp = isGlyph ? 0.9 : 0.89;
		dot.vx *= damp;
		dot.vy *= damp;
		dot.x += dot.vx * STEP;
		dot.y += dot.vy * STEP;
		heat = Math.min(1, heat);
		dot.mix += (heat - dot.mix) * (heat > dot.mix ? 0.14 : 0.018);
		if (dot.wait <= 0) dot.r += (dot.tr - dot.r) * 0.05;
	}

	function tick(dt: number) {
		time += dt;
		debt = Math.min(debt + dt, 0.05);
		while (debt >= STEP) {
			for (const rip of ripples) rip.age += STEP;
			for (const d of field) simulate(d, false);
			for (const d of glyphs) simulate(d, true);
			pointer.vx *= 0.94;
			pointer.vy *= 0.94;
			debt -= STEP;
		}
		ripples = ripples.filter((r) => r.age < RIPPLE_LIFE);
		if (glyphs.some((d) => d.tr === 0 && d.r < 0.1)) {
			glyphs = glyphs.filter((d) => d.tr > 0 || d.r >= 0.1);
		}
	}

	function drawGlyphs() {
		const c = ctx!;
		const still = reduced.matches;
		for (const d of glyphs) {
			if (d.r < 0.12) continue;
			const sheen = still ? 0 : sheenAt(d.x, d.y, time);
			c.fillStyle = colourAt(d.x, d.y, time, Math.max(sheen, d.mix), dark, width);
			c.beginPath();
			c.arc(d.x, d.y - scroll, d.r * (1 + sheen * 0.1 + d.mix * 0.12), 0, 6.2832);
			c.fill();
		}
	}

	function drawField() {
		const c = ctx!;
		const still = reduced.matches;
		const rest = dark ? REST_DARK : REST_LIGHT;
		// Resting dots share one path; only coloured ones need their own fill.
		const lit: Dot[] = [];
		c.beginPath();
		for (const d of field) {
			if (d.r < 0.12) continue;
			if (d.mix > 0.02) {
				lit.push(d);
				continue;
			}
			let r = d.r;
			if (!still) {
				r *= 1 + 0.16 * (Math.sin(d.hx * 0.008 + time * 0.7) + Math.sin(d.hy * 0.011 - time * 0.5)
					+ Math.sin((d.hx + d.hy) * 0.006 + time * 0.35));
			}
			c.moveTo(d.x + r, d.y);
			c.arc(d.x, d.y, r, 0, 6.2832);
		}
		c.fillStyle = `rgba(${rest},0.62)`;
		c.fill();

		for (const d of lit) {
			const m = d.mix;
			const hue = HUES[d.hue];
			c.fillStyle = `rgba(${rest.map((v, i) => Math.round(v + (hue[i] - v) * m))},${0.62 + m * 0.35})`;
			c.beginPath();
			c.arc(d.x, d.y, d.r * (1 + m * 0.95), 0, 6.2832);
			c.fill();
		}
	}

	function frame(now: number) {
		raf = 0;
		const dt = Math.min((now - last) / 1000, 0.05);
		last = now;
		if (!reduced.matches) tick(dt);
		ctx!.clearRect(0, 0, width, height);
		drawField();
		drawGlyphs();
		if (!reduced.matches && !document.hidden) raf = requestAnimationFrame(frame);
	}

	function wake() {
		if (raf) return;
		last = performance.now();
		raf = requestAnimationFrame(frame);
	}

	window.addEventListener('pointermove', (e) => {
		if (pointer.on) {
			const cap = (v: number) => Math.max(-900, Math.min(900, v));
			pointer.vx = cap(pointer.vx + (e.clientX - pointer.x) * 14);
			pointer.vy = cap(pointer.vy + (e.clientY - pointer.y) * 14);
		}
		pointer.x = e.clientX;
		pointer.y = e.clientY;
		pointer.on = true;
	}, { passive: true });
	window.addEventListener('pointerdown', (e) => {
		if (reduced.matches) return;
		ripples.push({ x: e.clientX, y: e.clientY, age: 0 });
		if (ripples.length > 4) ripples.shift();
	}, { passive: true });
	const release = (e: PointerEvent) => {
		if (e.type === 'pointerleave' || e.pointerType !== 'mouse') pointer.on = false;
	};
	document.addEventListener('pointerleave', release);
	window.addEventListener('pointerup', release);
	window.addEventListener('pointercancel', release);

	window.addEventListener('scroll', () => {
		const moved = Math.max(-70, Math.min(70, window.scrollY - scroll));
		scroll = window.scrollY;
		measureQuiet();
		// The grid is dragged a little by the page, each dot by its own amount, then springs back.
		if (!reduced.matches) {
			for (const d of field) d.y -= moved * (0.12 + 0.2 * Math.abs(Math.sin(d.hx * 12.9 + d.hy * 78.2)));
		}
		if (reduced.matches) {
			settle();
			wake();
		}
	}, { passive: true });
	document.addEventListener('visibilitychange', () => !document.hidden && wake());
	reduced.addEventListener('change', () => layout());
	onTheme(() => {
		dark = isDark();
		wake();
	});
	window.addEventListener('resize', () => layout());
	document.addEventListener('astro:after-swap', () => {
		watchText();
		layout();
	});
	document.fonts.ready.then(() => layout());
	watchText();
	layout();
}
