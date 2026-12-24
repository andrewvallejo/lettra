import { expect, test, type Page } from '@playwright/test';

const paragraph = 'I am applying for the doctor role at OmniBark because I follow the work there.';
const longLetter = ['Dear OmniBark,', ...Array(20).fill(paragraph), 'Thank you, Andrew'].join(
	'\n\n'
);

const editorIn = (page: Page) => page.getByRole('textbox', { name: 'Cover letter' });

const paste = (page: Page, text: string) =>
	editorIn(page).evaluate(async (editor, text) => {
		// The editor hears about a moved cursor a few milliseconds after the key press
		await new Promise((done) => setTimeout(done, 50));
		const clipboardData = new DataTransfer();
		clipboardData.setData('text/plain', text);
		editor.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true }));
	}, text);

const pasteLetter = async (page: Page, letter: string) => {
	await page.goto('/');
	await page.getByRole('button', { name: 'Paste letter' }).waitFor();
	await paste(page, letter);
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

/** Link a selected phrase, optionally renaming it, and go back to the letter. */
const linkPhrase = async (page: Page, phrase: string, line = 0, name = '') => {
	await editorIn(page).focus();
	await page
		.locator('.letter p')
		.nth(line)
		.evaluate((element, text) => {
			const node = [...element.childNodes].find((child) => child.textContent?.includes(text))!;
			const start = node.textContent!.indexOf(text);
			getSelection()!.setBaseAndExtent(node, start, node, start + text.length);
		}, phrase);
	await page.getByRole('button', { name: `Link ${phrase} in` }).click();
	await page.keyboard.type(name);
	await page.keyboard.press('Enter');
	await expect(editorIn(page)).toBeFocused();
};

test("a letter that won't open is kept until it's discarded", async ({ page }) => {
	await page.goto('/');
	await page.evaluate(() => {
		const content = [{ type: 'paragraph', content: [{ type: 'text', text: 'My only copy' }] }];
		localStorage.setItem('lettra:letter', JSON.stringify({ type: 'doc', content }));
	});
	await page.reload();
	await page.getByRole('button', { name: 'Paste letter' }).waitFor();
	await editorIn(page).tap();
	await page.keyboard.type('x');
	await page.reload();

	await expect(editorIn(page)).toHaveText('x');
	await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.getByRole('button', { name: 'Copy text' }).tap();
	await expect(page.getByRole('status')).toHaveText('Copied');
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('My only copy');

	await page.getByRole('button', { name: 'Discard' }).tap();
	await page.reload();
	await expect(page.getByRole('button', { name: 'Copy', exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Copy text' })).toHaveCount(0);
});

test("a letter that won't open can be copied by hand", async ({ page }) => {
	await page.addInitScript(() => {
		navigator.clipboard.writeText = () => Promise.reject(new Error('Not allowed'));
		localStorage.setItem(
			'lettra:unreadable',
			JSON.stringify({ content: [{ content: [{ text: 'My only copy' }] }] })
		);
	});
	await page.goto('/');
	await page.getByRole('button', { name: 'Copy text' }).tap();
	const field = page.getByRole('textbox', { name: 'The other letter' });
	await expect(field).toHaveValue('My only copy');
	await expect(field).toBeFocused();
	expect(await page.evaluate(() => getSelection()?.toString())).toBe('My only copy');
});

test("a letter that won't open is safe when storage is full", async ({ page }) => {
	const saved = () => page.evaluate(() => localStorage.getItem('lettra:letter'));

	await page.goto('/');
	await page.evaluate(() => {
		const text = 'My only copy. '.repeat(500);
		const content = [{ type: 'paragraph', content: [{ type: 'text', text }] }];
		localStorage.setItem('lettra:letter', JSON.stringify({ type: 'doc', content }));
		for (let size = 2 ** 20, i = 0; size > 256; i++) {
			try {
				localStorage.setItem(`filler ${i}`, 'x'.repeat(size));
			} catch {
				size /= 2;
			}
		}
	});
	await page.reload();
	await page.getByRole('button', { name: 'Paste letter' }).waitFor();
	await editorIn(page).tap();
	await page.keyboard.type('Dear Dana');
	await expect(page.getByText("so this one isn't saved yet")).toBeVisible();
	expect(await saved()).toContain('My only copy');

	await page.getByRole('button', { name: 'Discard' }).tap();
	expect(await saved()).not.toContain('My only copy');
	await page.reload();
	await expect(editorIn(page)).toHaveText('Dear Dana');
});

test("the dock says so when the letter can't be saved", async ({ page }) => {
	const warning = page.getByText("This letter isn't saved");

	await pasteLetter(page, 'Dear Dana');
	await expect(warning).toHaveCount(0);
	await page.evaluate(() => {
		const write = Storage.prototype.setItem;
		Storage.prototype.setItem = () => {
			Storage.prototype.setItem = write;
			throw new Error('Full');
		};
	});
	await paste(page, 'x');
	await expect(warning).toBeVisible();
	await paste(page, 'y');
	await expect(warning).toHaveCount(0);
});

test("a letter that couldn't be read at first is kept", async ({ page }) => {
	await pasteLetter(page, 'My only copy');
	await page.addInitScript(() => {
		const read = Storage.prototype.getItem;
		let isRefused = true;
		Storage.prototype.getItem = function (key) {
			if (key !== 'lettra:letter' || !isRefused) return read.call(this, key);
			isRefused = false;
			throw new Error('Not allowed');
		};
	});
	await page.reload();
	await page.getByRole('button', { name: 'Paste letter' }).waitFor();
	await editorIn(page).tap();
	await page.keyboard.type('x');
	await expect(page.getByRole('button', { name: 'Copy text' })).toBeVisible();
	expect(await page.evaluate(() => localStorage.getItem('lettra:unreadable'))).toContain(
		'My only copy'
	);
});

test("discarding in one tab keeps another tab's new letter", async ({ page, context }) => {
	const saved = () => page.evaluate(() => JSON.stringify(localStorage));

	await page.goto('/');
	await page.evaluate(() => {
		const content = [{ type: 'paragraph', content: [{ type: 'text', text: 'Old words' }] }];
		localStorage.setItem('lettra:letter', JSON.stringify({ type: 'doc', content }));
	});
	// Neither tab has room to move the old letter when it opens
	await context.addInitScript(() => {
		const write = Storage.prototype.setItem;
		Storage.prototype.setItem = function (key, value) {
			if (!document.body?.dataset.hasRoom) throw new Error('Full');
			write.call(this, key, value);
		};
	});
	await page.reload();
	const other = await context.newPage();
	await other.goto('/');
	await other.getByRole('button', { name: 'Discard' }).waitFor();
	for (const tab of [page, other])
		await tab.evaluate(() => (document.body.dataset.hasRoom = 'yes'));

	await editorIn(page).tap();
	await page.keyboard.type('New draft');
	await other.getByRole('button', { name: 'Discard' }).tap();
	expect(await saved()).toContain('New draft');
	expect(await saved()).not.toContain('Old words');

	await editorIn(other).tap();
	await other.keyboard.type('Typed elsewhere');
	expect(await saved()).toContain('New draft');
	expect(await saved()).toContain('Typed elsewhere');
	await expect(other.getByText("There's another saved letter")).toBeVisible();

	// Each tab sets the other's letter aside, and drops its own old one
	await page.bringToFront();
	await editorIn(page).focus();
	await page.keyboard.type('!');
	const aside = await page.evaluate(() => localStorage.getItem('lettra:unreadable'));
	expect(aside).toContain('Typed elsewhere');
	expect(aside).not.toContain('New draft');
	await expect.poll(saved).toContain('New draft!');
});

test('a linked word that gets split or merged goes back to plain text', async ({ page }) => {
	const words = page.locator('.wordiable');

	await pasteLetter(page, 'Dear Acme');
	await linkPhrase(page, 'Acme');
	await page.keyboard.press('ArrowLeft');
	await page.keyboard.press('ArrowLeft');
	await paste(page, 'XYZ');
	await expect(editorIn(page)).toHaveText('Dear AcXYZme');
	await expect(words).toHaveCount(0);

	await page.evaluate(() => localStorage.clear());
	await pasteLetter(page, 'Acme\nAcme');
	await linkPhrase(page, 'Acme');
	await expect(words).toHaveCount(2);
	await page.keyboard.press('Delete');
	await expect(editorIn(page)).toHaveText('AcmeAcme');
	await expect(words).toHaveCount(0);

	await page.evaluate(() => localStorage.clear());
	await pasteLetter(page, 'Acme team\nAcme');
	await linkPhrase(page, 'Acme');
	await expect(words).toHaveCount(2);
	await page.keyboard.press('Delete');
	await expect(editorIn(page)).toHaveText('AcmeteamAcme');
	await expect(words).toHaveCount(1);
	await page.keyboard.type(' ');
	await expect(words).toHaveCount(2);

	await page.evaluate(() => localStorage.clear());
	await pasteLetter(page, '( Acme team');
	await linkPhrase(page, 'Acme');
	await page.keyboard.type('s');
	for (let i = 0; i < 'Acmes'.length; i++) await page.keyboard.press('ArrowLeft');
	await page.keyboard.press('Backspace');
	await expect(editorIn(page)).toHaveText('(Acmes team');
	await expect(words).toHaveText(['Acme']);
});

test('text that fits two linked words joins the longer one', async ({ page }) => {
	const words = page.locator('.wordiable');
	const linked = ['Acme Labs', 'Labs', 'Acme Labs'];

	await pasteLetter(page, 'Acme Labs\nLabs');
	await linkPhrase(page, 'Acme Labs');
	await linkPhrase(page, 'Labs', 1);
	await paste(page, '\nAcme Labs.');
	await expect(words).toHaveText(linked);
	await page.keyboard.press('ControlOrMeta+z');
	await expect(words).toHaveText(linked.slice(0, 2));
	await page.keyboard.press('ControlOrMeta+Shift+z');
	await expect(words).toHaveText(linked);
});

for (const { old, now, rest, left } of [
	{ old: 'Axis', now: 'Nova', rest: 'İ axis!', left: ['axis'] },
	{ old: 'Meta', now: 'Nova', rest: 'I tidy metadata.', left: [] },
	{ old: 'IT', now: 'Design', rest: 'I like it.', left: [] },
	{ old: 'doctor', now: 'nurse', rest: 'Two doctors.', left: ['doctor'] },
	{ old: 'Acme', now: 'Acme Labs', rest: 'I use acme daily.', left: ['acme'] },
	{ old: 'IBM Research', now: 'Nova', rest: 'I like IBM.', left: ['IBM'] },
	{ old: 'Acme Labs', now: 'Acme Studio', rest: 'Acme has good labs.', left: ['labs'] },
	{ old: 'Sam Smith', now: 'Nova', rest: 'Thanks, Sam.', left: ['Sam'] },
	{ old: 'The Gap', now: 'Nova', rest: 'The work is good.', left: [] },
	{ old: 'Box', now: 'Nova', rest: 'I sold Boxes.', left: ['Boxes'] },
	{ old: 'company', now: 'team', rest: 'Two companies.', left: ['companies'] }
]) {
	test(`${old} to ${now} finds ${left[0] ?? 'nothing'} in "${rest}"`, async ({ page }) => {
		await pasteLetter(page, `Dear ${old},\n${rest}`);
		await linkPhrase(page, old, 0, now);
		await expect(editorIn(page)).toContainText(`Dear ${now},`);
		await expect(page.locator('.letter .leftover')).toHaveText(left);
		if (!left.length) return;
		await page.getByRole('button', { name: 'Keep' }).tap();
		await expect(page.locator('.letter .leftover')).toHaveCount(0);
	});
}

test('tapping away from a half-typed name can be undone', async ({ page }) => {
	const words = page.locator('.wordiable');

	await pasteLetter(page, 'Dear OmniBark,\nThank you, OmniBark.\nAndrew');
	await linkPhrase(page, 'OmniBark');
	await words.last().tap();
	await page.keyboard.type('No');
	await page.locator('.letter p').last().tap();
	await expect(words).toHaveText(['No', 'No']);
	await expect(page.getByText('Changed in 2 places')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Link Andrew' })).toHaveCount(0);
	const link = page.getByRole('button', { name: 'Link Thank in' });
	await page.getByText('Thank you').tap({ position: { x: 20, y: 12 } });
	await expect(link).toBeVisible();
	await page.getByRole('button', { name: 'Undo' }).tap();
	await expect(words).toHaveText(['OmniBark', 'OmniBark']);
	// That word has moved, so linking it now would overwrite something else
	await expect(link).toHaveCount(0);
});

test('renaming stays in view on a short window with many linked words', async ({ page }) => {
	const names = 'Alpha Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliet'.split(' ');

	await page.setViewportSize({ width: 1024, height: 480 });
	await pasteLetter(page, names.join('\n'));
	for (const [line, name] of names.entries()) await linkPhrase(page, name, line);
	await page.locator('.wordiable').first().click();
	await expect(page.getByRole('button', { name: 'done' })).toBeInViewport({ ratio: 1 });
	await expect(page.getByLabel('Replace Alpha')).toBeInViewport({ ratio: 1 });
});

test('a linked word opens on the first click after Done', async ({ page }) => {
	await pasteLetter(page, 'Dear OmniBark,\nThank you, OmniBark.');
	await linkPhrase(page, 'OmniBark');
	// A real click takes a moment, long enough for the letter to redraw under it
	await page.locator('.wordiable').last().click({ delay: 70 });
	await expect(page.getByRole('textbox', { name: 'Replace OmniBark' })).toBeFocused();
});
