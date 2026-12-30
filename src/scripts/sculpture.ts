/**
 * The home page's 3D dot sculpture. One set of dots takes the shape of each interest:
 * a neural network, a code tag, a trefoil knot and a sunflower-spiral bloom.
 * Drag to spin it, click for the next shape.
 */
import { colourAt } from './spectrum';
import { isDark, onTheme } from './theme';

type Vec = [number, number, number];
type Shape = (count: number, font: string) => Vec[];

const jitter = (size: number) => (Math.random() - 0.5) * size;

const network: Shape = (count) => {
	const layers = [3, 5, 5, 2];
	const nodes: Vec[][] = layers.map((n, l) =>
		Array.from({ length: n }, (_, i) => {
			const a = (i / n) * Math.PI * 2 + l * 0.5;
			const r = n > 2 ? 0.62 : 0.36;
			return [-0.96 + (l * 1.92) / (layers.length - 1), Math.sin(a) * r, Math.cos(a) * r];
		}),
	);
	const all = nodes.flat();
	const edges = nodes.slice(1).flatMap((to, l) => nodes[l].flatMap((a) => to.map((b) => [a, b])));
	const balls = Math.floor(count * 0.45);
	return Array.from({ length: count }, (_, i) => {
		if (i < balls) {
			const node = all[i % all.length];
			const y = 1 - 2 * Math.random(), a = Math.random() * 6.283, r = Math.sqrt(1 - y * y);
			return [node[0] + Math.cos(a) * r * 0.105, node[1] + y * 0.105, node[2] + Math.sin(a) * r * 0.105];
		}
		const j = i - balls;
		const [a, b] = edges[j % edges.length];
		const t = ((Math.floor(j / edges.length) + 0.5) * edges.length) / (count - balls);
		return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
	});
};

const tag: Shape = (count, font) => {
	const c = document.createElement('canvas');
	c.width = 300;
	c.height = 180;
	const g = c.getContext('2d', { willReadFrequently: true })!;
	g.font = `600 150px ${font}`;
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	g.fillText('</>', 150, 94);
	const data = g.getImageData(0, 0, 300, 180).data;
	const flat: [number, number][] = [];
	for (let y = 0; y < 180; y += 5) {
		for (let x = 0; x < 300; x += 5) {
			if (data[(y * 300 + x) * 4 + 3] > 120) flat.push([(x - 150) / 128, (y - 90) / 128]);
		}
	}
	if (!flat.length) return knot(count, font);
	// Stacked copies give the glyphs thickness.
	return Array.from({ length: count }, (_, i) => {
		const [x, y] = flat[i % flat.length];
		return [x, y, ((Math.floor(i / flat.length) % 5) - 2) * 0.075];
	});
};

const knot: Shape = (count) =>
	Array.from({ length: count }, (_, i) => {
		const t = (i / count) * Math.PI * 2;
		const at = (u: number): Vec => [
			(Math.sin(u) + 2 * Math.sin(2 * u)) / 3,
			(Math.cos(u) - 2 * Math.cos(2 * u)) / 3,
			-Math.sin(3 * u) / 3,
		];
		const [x, y, z] = at(t);
		const [x2, y2] = at(t + 0.01);
		const len = Math.hypot(x2 - x, y2 - y) || 1;
		const a = i * 2.4;
		const r = 0.135;
		return [
			x + ((y - y2) / len) * Math.cos(a) * r,
			y + ((x2 - x) / len) * Math.cos(a) * r,
			z + Math.sin(a) * r,
		];
	});

const bloom: Shape = (count) =>
	Array.from({ length: count }, (_, i) => {
		const a = i * 2.399963;
		const d = Math.sqrt((i + 0.5) / count);
		const r = d * (0.8 + 0.24 * Math.cos(a * 6) * d * d);
		return [Math.cos(a) * r, Math.sin(a) * r, 0.42 - 1.15 * d * d + 0.62 * d ** 4 + 0.1 * Math.cos(a * 6) * d];
	});

const shapes: Record<string, Shape> = { network, tag, knot, bloom };
/** These read from the front, so they sway instead of turning all the way round. */
const FACING = new Set(['network', 'tag']);
const HOLD = 6;

function mount(canvas: HTMLCanvasElement): () => void {
	const ctx = canvas.getContext('2d');
	const buttons = [...document.querySelectorAll<HTMLButtonElement>('button[data-shape]')];
	if (!ctx || !buttons.length) return () => {};

	const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
	const stop = new AbortController();
	const { signal } = stop;
	const count = window.innerWidth < 700 ? 850 : 1500;
	const font = getComputedStyle(canvas).fontFamily;
	const cache = new Map<string, Vec[]>();
	const dots = Array.from({ length: count }, () => ({
		p: [jitter(3), jitter(3), jitter(3)] as Vec,
		// Dots arrive at their own pace, so a change of shape reads as a flow.
		pace: 0.035 + Math.random() * 0.07,
	}));
	let target: Vec[] = [];
	let current = 0;
	let auto = true;
	let since = 0;
	let width = 0, height = 0, left = 0, top = 0;
	let yaw = 0.5, pitch = -0.25, spin = 0;
	let drag: { x: number; y: number; moved: number } | null = null;
	const lean = { x: 0, y: 0, tx: 0, ty: 0 };
	let raf = 0, last = 0, time = 0;
	let visible = false;

	function show(index: number) {
		current = index % buttons.length;
		since = 0;
		const name = buttons[current].dataset.shape ?? '';
		if (!cache.has(name)) cache.set(name, (shapes[name] ?? knot)(count, font));
		target = cache.get(name)!;
		buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === current)));
		if (reduced.matches) {
			dots.forEach((d, i) => (d.p = [...target[i]]));
			draw();
		}
	}

	function draw() {
		const c = ctx!;
		const dark = isDark();
		const isNet = buttons[current].dataset.shape === 'network';
		c.clearRect(0, 0, width, height);
		const scale = Math.min(width, height) * 0.41;
		const cy = Math.cos(yaw + lean.x), sy = Math.sin(yaw + lean.x);
		const cp = Math.cos(pitch + lean.y), sp = Math.sin(pitch + lean.y);
		const size = Math.min(width, height) / 175;
		for (const { p } of dots) {
			const x1 = p[0] * cy + p[2] * sy;
			const z1 = p[2] * cy - p[0] * sy;
			const y2 = p[1] * cp - z1 * sp;
			const z2 = z1 * cp + p[1] * sp;
			const near = 3.4 / (3.4 - z2);
			const x = width / 2 + x1 * near * scale;
			const y = height / 2 + y2 * near * scale;
			const depth = Math.max(0, Math.min(1, (z2 + 1.1) / 2.2));
			// Signals run through the network from input to output.
			const pulse = isNet ? Math.max(0, Math.cos((p[0] - time * 0.9) * 3.2)) ** 10 : 0;
			c.globalAlpha = 0.22 + depth * 0.78;
			c.fillStyle = colourAt(left + x, top + y, time, pulse, dark, window.innerWidth);
			c.beginPath();
			c.arc(x, y, size * (0.4 + depth * 0.62) * (1 + pulse * 0.6), 0, 6.2832);
			c.fill();
		}
		c.globalAlpha = 1;
	}

	function frame(now: number) {
		raf = 0;
		const dt = Math.min((now - last) / 1000, 0.05);
		last = now;
		time += dt;
		if (!drag) {
			since += dt;
			if (FACING.has(buttons[current].dataset.shape ?? '')) {
				const turns = Math.round(yaw / (Math.PI * 2)) * Math.PI * 2;
				yaw += (turns + Math.sin(time * 0.6) * 0.5 - yaw) * Math.min(1, dt * 1.8) + spin * dt;
			} else {
				yaw += (0.28 + spin) * dt;
			}
			spin *= Math.exp(-dt * 1.6);
			pitch += (-0.25 - pitch) * Math.min(1, dt * 0.8);
		}
		if (auto && since > HOLD) show(current + 1);
		lean.x += (lean.tx - lean.x) * 0.06;
		lean.y += (lean.ty - lean.y) * 0.06;
		const speed = dt * 60;
		dots.forEach((d, i) => {
			const k = Math.min(1, d.pace * speed);
			for (let a = 0; a < 3; a++) d.p[a] += (target[i][a] - d.p[a]) * k;
		});
		draw();
		wake();
	}

	function wake() {
		if (raf || !visible || reduced.matches) return;
		raf = requestAnimationFrame(frame);
	}

	function resize() {
		const box = canvas.getBoundingClientRect();
		width = box.width;
		height = box.height;
		left = box.left;
		top = box.top + window.scrollY;
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
		if (target.length) draw();
	}

	const choose = (i: number) => {
		auto = false;
		if (i !== current) show(i);
	};
	buttons.forEach((b, i) => {
		b.addEventListener('click', () => choose(i), { signal });
		b.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && choose(i), { signal });
	});

	canvas.addEventListener('pointerdown', (e) => {
		drag = { x: e.clientX, y: e.clientY, moved: 0 };
		canvas.setPointerCapture(e.pointerId);
	}, { signal });
	canvas.addEventListener('pointermove', (e) => {
		if (!drag) return;
		const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
		drag = { x: e.clientX, y: e.clientY, moved: drag.moved + Math.abs(dx) + Math.abs(dy) };
		yaw += dx * 0.009;
		pitch = Math.max(-1.4, Math.min(1.4, pitch - dy * 0.009));
		spin = Math.max(-7, Math.min(7, dx * 0.5));
		if (reduced.matches) draw();
	}, { signal });
	canvas.addEventListener('pointerup', () => {
		if (drag && drag.moved < 5) {
			auto = false;
			show(current + 1);
		}
		drag = null;
	}, { signal });
	canvas.addEventListener('pointercancel', () => (drag = null), { signal });
	window.addEventListener('pointermove', (e) => {
		if (e.pointerType !== 'mouse') return;
		lean.tx = (e.clientX / window.innerWidth - 0.5) * 0.5;
		lean.ty = -(e.clientY / window.innerHeight - 0.5) * 0.4;
	}, { passive: true, signal });

	const start = () => {
		last = performance.now();
		wake();
	};
	reduced.addEventListener('change', () => (reduced.matches ? show(current) : start()), { signal });
	const offTheme = onTheme(draw);
	const sizes = new ResizeObserver(resize);
	const views = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		if (visible) start();
		else {
			cancelAnimationFrame(raf);
			raf = 0;
		}
	});

	// The code tag is drawn with the site font, so wait for it.
	document.fonts.load(`600 40px ${font}`).catch(() => {}).then(() => {
		if (signal.aborted) return;
		show(0);
		sizes.observe(canvas);
		views.observe(canvas);
	});

	return () => {
		stop.abort();
		visible = false;
		cancelAnimationFrame(raf);
		offTheme();
		sizes.disconnect();
		views.disconnect();
	};
}

let cleanup = () => {};

export function mountSculpture() {
	cleanup();
	const canvas = document.querySelector<HTMLCanvasElement>('canvas[data-sculpture]');
	cleanup = canvas ? mount(canvas) : () => {};
}
