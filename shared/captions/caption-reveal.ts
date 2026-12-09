// Shared by Web/H5 and desktop; no React, DOM or STT dependencies.
// Carry the display cursor through a minimum-edit alignment of complete graphemes.
// Insertions before revealed text are corrections; insertions at its end still type.
export function mapRevealedGraphemes(
	previous: string[],
	next: string[],
	revealed: number,
) {
	let prefix = 0;
	while (
		prefix < previous.length &&
		prefix < next.length &&
		previous[prefix] === next[prefix]
	)
		prefix++;
	if (revealed <= prefix) return revealed;
	const newLength = next.length - prefix;
	const cursor = revealed - prefix;
	// Preserve the longest unchanged sequence first, then prefer substitutions
	// over equivalent delete/insert pairs. Otherwise a removed phrase can consume
	// a new tail as replacements. Scaling separates these two exact objectives.
	const editCost = previous.length + next.length + 2;
	let costs = Float64Array.from(
		{ length: newLength + 1 },
		(_, i) => i * editCost,
	);
	let positions = Uint32Array.from({ length: newLength + 1 }, (_, i) => i);
	let nextCosts = new Float64Array(newLength + 1);
	let nextPositions = new Uint32Array(newLength + 1);
	for (let i = 1; i <= previous.length - prefix; i++) {
		nextCosts[0] = i * editCost;
		nextPositions[0] = 0;
		for (let j = 1; j <= newLength; j++) {
			const equal = previous[prefix + i - 1] === next[prefix + j - 1];
			const replace = costs[j - 1] + (equal ? 0 : editCost * 2 - 1);
			const insert = nextCosts[j - 1] + editCost;
			const remove = costs[j] + editCost;
			if (insert <= replace && insert <= remove) {
				// Prefer trailing insertions over replaying them as prefix replacements.
				nextCosts[j] = insert;
				nextPositions[j] = i < cursor ? j : nextPositions[j - 1];
			} else if (replace <= remove) {
				nextCosts[j] = replace;
				nextPositions[j] = i <= cursor ? j : positions[j - 1];
			} else {
				nextCosts[j] = remove;
				nextPositions[j] = i <= cursor ? j : positions[j];
			}
		}
		[costs, nextCosts] = [nextCosts, costs];
		[positions, nextPositions] = [nextPositions, positions];
	}
	return prefix + positions[newLength];
}
