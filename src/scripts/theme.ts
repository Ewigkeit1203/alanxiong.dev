/**
 * Light/dark theme. Follows the system unless the visitor picks the other one, which is
 * stored and set as <html data-theme>. An inline script in BaseHead applies it before paint.
 */
const system = window.matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;
const listeners = new Set<() => void>();

export const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : system.matches);

/** Calls back on every theme change. Returns an unsubscribe function. */
export function onTheme(fn: () => void) {
	listeners.add(fn);
	return () => {
		listeners.delete(fn);
	};
}

function sync() {
	const dark = isDark();
	document.querySelector('[data-theme-toggle]')?.setAttribute('aria-pressed', String(dark));
	document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0c0d11' : '#f6f7fb');
}

function apply(dark: boolean) {
	const theme = dark ? 'dark' : 'light';
	const override = dark !== system.matches;
	if (override) root.dataset.theme = theme;
	else delete root.dataset.theme;
	try {
		if (override) localStorage.setItem('theme', theme);
		else localStorage.removeItem('theme');
	} catch {
		// Storage can be blocked; the choice then lasts until reload.
	}
	sync();
	listeners.forEach((fn) => fn());
}

/** Switch theme, with the new one opening as a circle from the button. */
function toggle(button: Element) {
	const dark = !isDark();
	const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (still || !document.startViewTransition) return apply(dark);

	const box = button.getBoundingClientRect();
	const x = box.left + box.width / 2;
	const y = box.top + box.height / 2;
	const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
	root.dataset.themeSwitch = '';
	const transition = document.startViewTransition(() => apply(dark));
	transition.ready
		.then(() => {
			root.animate(
				{ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
				{ duration: 550, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'both', pseudoElement: '::view-transition-new(root)' },
			);
		})
		.catch(() => {});
	transition.finished.finally(() => delete root.dataset.themeSwitch);
}

document.addEventListener('click', (e) => {
	const button = e.target instanceof Element && e.target.closest('[data-theme-toggle]');
	if (button) toggle(button);
});
system.addEventListener('change', () => {
	sync();
	listeners.forEach((fn) => fn());
});
// Page navigation replaces the attributes on <html>, so carry the choice across.
document.addEventListener('astro:before-swap', (e) => {
	const theme = root.dataset.theme;
	if (theme) e.newDocument.documentElement.dataset.theme = theme;
});
document.addEventListener('astro:after-swap', sync);
sync();
