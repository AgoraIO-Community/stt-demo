/** Measure only the first visible text row, without moving any caption content. */
export function measureCaptionTopClip(viewport: HTMLElement): number {
	if (viewport.scrollTop <= 1) return 0;
	const paragraph = viewport.querySelector("p");
	if (!paragraph) return 0;
	const range = document.createRange();
	const top = viewport.getBoundingClientRect().top;
	const spans = paragraph.children;
	// Sentence blocks and continuous spans both retain chronological DOM order.
	let low = 0;
	let high = spans.length;
	while (low < high) {
		const middle = (low + high) >>> 1;
		range.selectNodeContents(spans[middle]);
		if (range.getBoundingClientRect().bottom <= top) low = middle + 1;
		else high = middle;
	}
	const span = spans[low];
	if (!span) return 0;
	const walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const text = node as Text;
		if (!text.length) continue;
		range.selectNodeContents(text);
		if (range.getBoundingClientRect().bottom <= top) continue;
		// Binary search within this span rather than measuring all historical rows.
		let start = 0;
		let end = text.length;
		while (start < end) {
			const middle = (start + end) >>> 1;
			range.setStart(text, middle);
			range.setEnd(text, middle + 1);
			if (range.getBoundingClientRect().bottom <= top) start = middle + 1;
			else end = middle;
		}
		if (start === text.length) continue;
		range.setStart(text, start);
		range.setEnd(text, start + 1);
		const row = range.getBoundingClientRect();
		const glyphHeight = row.bottom - row.top;
		const lineHeight =
			Number.parseFloat(getComputedStyle(paragraph).lineHeight) || glyphHeight;
		// Font bounding boxes can overlap adjacent line boxes. Do not clip the
		// next row's ascenders or mistake that overlap for a partial first row.
		const lineTop = row.top + (glyphHeight - lineHeight) / 2;
		return lineTop < top - 0.5
			? Math.max(
					0,
					Math.min(
						viewport.clientHeight,
						row.top + Math.min(glyphHeight, lineHeight) - top,
					),
				)
			: 0;
	}
	return 0;
}
