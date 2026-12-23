import { expect, test, type Page } from '@playwright/test';

const paragraph = 'I am applying for the doctor role at OmniBark because I follow the work there.';
const longLetter = ['Dear OmniBark,', ...Array(20).fill(paragraph), 'Thank you, Andrew'].join(
	'\n\n'
);

const editorIn = (page: Page) => page.getByRole('textbox', { name: 'Cover letter' });

const pasteLetter = async (page: Page, letter: string) => {
	await page.goto('/');
	await page.getByRole('button', { name: 'Paste letter' }).waitFor();
	await editorIn(page).evaluate((editor, text) => {
		const clipboardData = new DataTransfer();
		clipboardData.setData('text/plain', text);
		editor.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true }));
	}, letter);
};

const linkFirst = async (page: Page, word: string) => {
	await page.getByText(word).first().scrollIntoViewIfNeeded();
	const place = await editorIn(page).evaluate((editor, text) => {
		const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
		while (walker.nextNode()) {
			const node = walker.currentNode as Text;
			const start = node.data.indexOf(text);
			if (start === -1) continue;
			const range = document.createRange();
			range.setStart(node, start);
			range.setEnd(node, start + text.length);
			const { x, y, width, height } = range.getBoundingClientRect();
			return { x: x + width / 2, y: y + height / 2 };
		}
		throw new Error(`${text} isn't in the letter`);
	}, word);
	await page.touchscreen.tap(place.x, place.y);
	await page.getByRole('button', { name: `Link ${word}` }).tap();
};

test.use({ hasTouch: true, viewport: { width: 390, height: 700 } });

test('nothing blocks typing when the app opens', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: 'Paste letter' }).waitFor();
	await editorIn(page).tap();
	await page.keyboard.type('Dear Dana,');
	await expect(editorIn(page)).toHaveText('Dear Dana,');
});

for (const which of ['first', 'last'] as const) {
	test(`renaming the ${which} copy in a long letter updates them all`, async ({ page }) => {
		await pasteLetter(page, longLetter);
		await linkFirst(page, 'OmniBark');
		await page.keyboard.press('Enter');

		const words = page.locator('.wordiable');
		await expect(words).toHaveCount(21);
		await words[which]().tap();
		await page.keyboard.type('Nova');
		await page.keyboard.press('Enter');
		await expect(editorIn(page)).toBeFocused();
		await page.keyboard.type(' now');

		await expect(words).toHaveText(Array(21).fill('Nova'));
		await expect(editorIn(page)).not.toContainText('OmniBark');
		await expect(editorIn(page)).toContainText('Nova now');
		await expect(words[which]()).toBeInViewport();
	});
}

test('an old name left behind is pointed out', async ({ page }) => {
	await pasteLetter(page, 'Dear Flamingo,\nI still have the flamingo sticker.');
	await linkFirst(page, 'Flamingo');
	await page.keyboard.type('Nova');
	await page.keyboard.press('Enter');

	await expect(page.locator('.letter .leftover')).toHaveText('flamingo');
	await page.getByRole('button', { name: 'Use Nova' }).tap();
	await expect(editorIn(page)).toHaveText('Dear Nova,I still have the Nova sticker.');
	await expect(page.locator('.letter .leftover')).toHaveCount(0);
});

test('the letter is still there after a reload', async ({ page }) => {
	await pasteLetter(page, 'Dear OmniBark,\nThank you, OmniBark.');
	await linkFirst(page, 'OmniBark');
	await page.keyboard.press('Enter');
	await page.reload();
	await expect(page.locator('.wordiable')).toHaveText(['OmniBark', 'OmniBark']);
});
