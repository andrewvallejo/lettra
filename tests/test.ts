import { expect, test } from '@playwright/test';

test('the editor links repeated wordiables in a cover letter', async ({ page }) => {
	test.setTimeout(45_000);
	await page.goto('/');
	await expect(page).toHaveTitle('Lettra');

	const editor = page.locator('#editor');
	await expect(editor).toHaveValue(/hit any key to clear editor and begin!$/, { timeout: 20_000 });
	await editor.press('Space');
	await editor.fill('Dear \\OmniBark\\ Hirer \\OmniBark\\');
	await expect(page.locator('.live-text .wordiable')).toHaveCount(2);
});

test('escaped text renders safely and inline editing can be cancelled', async ({ page }) => {
	test.setTimeout(45_000);
	await page.goto('/');
	const editor = page.locator('#editor');
	await expect(editor).toHaveValue(/hit any key to clear editor and begin!$/, { timeout: 20_000 });
	await editor.press('Space');
	await editor.fill('Dear \\OmniBark\\ Hirer \\OmniBark\\ <img src=x onerror=alert(1)>');
	await expect(page.locator('.live-text .wordiable')).toHaveCount(2);
	await expect(page.locator('.live-text img')).toHaveCount(0);
	await page.locator('.live-text .wordiable').first().dblclick();
	const input = page.locator('.live-text input');
	await expect(input).toBeVisible();
	await input.fill('Starlight');
	await input.press('Escape');
	await expect(editor).toHaveValue(
		'Dear \\OmniBark\\ Hirer \\OmniBark\\ <img src=x onerror=alert(1)>'
	);
});

test('inline replacement updates repeated wordiables', async ({ page }) => {
	test.setTimeout(45_000);
	await page.goto('/');
	const editor = page.locator('#editor');
	await expect(editor).toHaveValue(/hit any key to clear editor and begin!$/, { timeout: 20_000 });
	await editor.press('Space');
	await editor.fill('Dear \\OmniBark\\ Hirer \\OmniBark\\');
	await page.locator('.live-text .wordiable').first().dblclick();
	const input = page.locator('.live-text input');
	await input.fill('Starlight');
	await input.press('Enter');
	await expect(editor).toHaveValue('Dear \\Starlight\\ Hirer \\Starlight\\ ');
});

test('double-clicking a repeated wordiable selects its text', async ({ page }) => {
	test.setTimeout(45_000);
	const errors: Error[] = [];
	page.on('pageerror', (error) => errors.push(error));
	await page.goto('/');
	const editor = page.locator('#editor');
	await expect(editor).toHaveValue(/hit any key to clear editor and begin!$/, { timeout: 20_000 });
	await editor.press('Space');
	await editor.fill('Dear \\OmniBark\\ Hirer \\OmniBark\\');
	await page.locator('.live-text .wordiable').last().dblclick();
	await expect(page.locator('.live-text input')).toBeFocused();
	await page.keyboard.type('Starlight');
	await page.keyboard.press('Enter');
	// Outlast the click timer, which could undo a quick save
	await page.waitForTimeout(400);
	await expect(editor).toHaveValue('Dear \\Starlight\\ Hirer \\Starlight\\ ');
	await expect(editor).toBeFocused();
	await page.keyboard.type('team');
	await expect(editor).toHaveValue('Dear \\Starlight\\ Hirer \\Starlight\\ team');
	expect(errors).toEqual([]);
});

test('a key pressed as the instructions finish clears the editor', async ({ page }) => {
	test.setTimeout(45_000);
	await page.goto('/');
	const editor = page.locator('#editor');
	await editor.evaluate(
		(textArea: HTMLTextAreaElement) =>
			new Promise<void>((resolve) => {
				const interval = setInterval(() => {
					if (!textArea.value.endsWith('begin!')) return;
					clearInterval(interval);
					window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
					resolve();
				});
			})
	);
	await page.waitForTimeout(250);
	await expect(editor).toHaveValue('');
});

test('the editor stays below the header on narrow screens', async ({ page }) => {
	await page.goto('/');
	for (const width of [375, 640, 749, 800]) {
		await page.setViewportSize({ width, height: 844 });
		const header = await page.getByRole('banner').boundingBox();
		const editor = await page.locator('.editor').boundingBox();
		expect(editor!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
	}
});

test('the editor fits on phone screens', async ({ page }) => {
	await page.goto('/');
	for (const width of [320, 375, 430]) {
		await page.setViewportSize({ width, height: 844 });
		const editor = await page.locator('.editor').boundingBox();
		expect(editor!.x).toBeGreaterThanOrEqual(0);
		expect(editor!.x + editor!.width).toBeLessThanOrEqual(width);
	}
});

test('a long letter scrolls with the text being typed', async ({ page }) => {
	test.setTimeout(45_000);
	await page.goto('/');
	const editor = page.locator('#editor');
	await expect(editor).toHaveValue(/hit any key to clear editor and begin!$/, { timeout: 20_000 });
	await editor.press('Space');
	await editor.fill('Dear \\OmniBark\\ Hirer,\n'.repeat(40));
	await page.keyboard.type('Sincerely');
	await expect(page.getByText('Sincerely')).toBeInViewport();

	const wordiable = page.locator('.live-text .wordiable').first();
	await wordiable.dblclick();
	await page.keyboard.type('Starlight');
	await page.keyboard.press('Enter');
	await expect(wordiable).toHaveText('\\Starlight\\');
	await expect(wordiable).toBeInViewport();
});

test.describe('on a touch screen', () => {
	test.use({ hasTouch: true, viewport: { width: 375, height: 700 } });

	test('tapping the editor clears the instructions', async ({ page }) => {
		test.setTimeout(45_000);
		await page.goto('/');
		const editor = page.locator('#editor');
		await expect(editor).toHaveValue(/hit any key to clear editor and begin!$/, {
			timeout: 20_000
		});
		await page.touchscreen.tap(187, 350);
		await expect(editor).toHaveValue('');
		await expect(editor).toBeFocused();
		await page.keyboard.type('Dear');
		await expect(editor).toHaveValue('Dear');
	});

	test('two quick taps rename a wordiable', async ({ page }) => {
		test.setTimeout(45_000);
		await page.goto('/');
		const editor = page.locator('#editor');
		await expect(editor).toHaveValue(/hit any key to clear editor and begin!$/, {
			timeout: 20_000
		});
		await page.keyboard.press('Space');
		await editor.fill('Dear \\OmniBark\\ Hirer \\OmniBark\\');
		// WebKit sends two clicks for a double-tap, with no dblclick
		const word = page.locator('.live-text .wordiable').first();
		await word.dispatchEvent('click');
		await word.dispatchEvent('click');
		await expect(page.locator('.live-text input')).toBeFocused();
		await page.keyboard.type('Nova');
		await page.keyboard.press('Enter');
		await page.waitForTimeout(400);
		await expect(editor).toHaveValue('Dear \\Nova\\ Hirer \\Nova\\ ');
	});
});
