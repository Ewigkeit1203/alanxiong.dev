/**
 * Projects for the Work page; the first three are also featured on Home.
 * Delete a project's `draft: true` line to show it.
 */
export interface Project {
	/** Hidden everywhere while true. */
	draft?: boolean;
	slug: string;
	name: string;
	/** One line, for the home page. */
	short: string;
	description: string;
	stack: string;
	date: string;
	url: string;
	/** Dot display that illustrates it. See src/scripts/covers.ts. */
	cover: 'whale' | 'graph' | 'soup' | 'face' | 'sudoku';
	hue: number;
}

const ALL: Project[] = [
	{
		draft: true,
		slug: 'whale-pet',
		name: 'Whale Pet',
		short: 'A deep-sea companion who lives in your coding agent.',
		description:
			'大肥鱼, a deep-sea maid who keeps you company inside DSH, the DeepSeek harness. She follows your pointer, idles when you do, and announces each switch between peak and off-peak pricing.',
		stack: 'TypeScript',
		date: 'Nov 2026',
		url: 'https://github.com/Ewigkeit1203/dsh-whale-pet',
		cover: 'whale',
		hue: 0,
	},
	{
		draft: true,
		slug: 'slugplanner',
		name: 'SlugPlanner',
		short: 'An agent that plans your UCSC schedule.',
		description:
			'A course-planning agent for UC Santa Cruz. It maps prerequisites as a graph, finds the classes you can take next, and only then weighs professor ratings. Built with Maven Lam at the NVIDIA OpenClaw Hackathon.',
		stack: 'Python',
		date: 'May 2026',
		url: 'https://github.com/Ewigkeit1203/SlugPlanner',
		cover: 'graph',
		hue: 3,
	},
	{
		draft: true,
		slug: 'emotion-detection',
		name: 'Emotion Detection',
		short: 'A neural network that reads faces.',
		description:
			'A convolutional network that recognises facial expressions in a photo or live from a webcam. Final project for CMPM 17, made with Wei Wang.',
		stack: 'Python, PyTorch',
		date: 'Apr 2026',
		url: 'https://github.com/Ewigkeit1203/FER-Emotion-Detection',
		cover: 'face',
		hue: 2,
	},
	{
		draft: true,
		slug: 'chicken-soup',
		name: 'Chicken Soup',
		short: 'Encouraging words for budget language models.',
		description:
			"System prompts for when you can't afford $15 per million tokens. They push cheap models to reason properly and stop leaving placeholders in your code.",
		stack: 'Prompts',
		date: 'Nov 2026',
		url: 'https://github.com/Ewigkeit1203/ChickenSoup',
		cover: 'soup',
		hue: 1,
	},
	{
		draft: true,
		slug: 'just-sudoku',
		name: 'Just Sudoku',
		short: 'Sudoku for iPhone, and nothing else.',
		description: 'A free, lightweight Sudoku app for iPhone, written in SwiftUI with some help from AI.',
		stack: 'Swift',
		date: 'Apr 2026',
		url: 'https://github.com/Ewigkeit1203/Just-Sudoku-Swift-UI-',
		cover: 'sudoku',
		hue: 4,
	},
];

export const PROJECTS = ALL.filter((p) => !p.draft);
