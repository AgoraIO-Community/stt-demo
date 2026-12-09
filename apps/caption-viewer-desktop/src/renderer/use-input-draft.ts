import { useEffect, useRef, useState } from "react";

// Settings broadcasts may arrive while a field contains an unfinished edit.
export function useInputDraft(value: string) {
	const [draft, setDraft] = useState(value);
	const editing = useRef(false);
	useEffect(() => {
		if (!editing.current) setDraft(value);
	}, [value]);
	return {
		draft,
		setDraft,
		onFocus: () => {
			editing.current = true;
		},
		finish: (next: string) => {
			editing.current = false;
			setDraft(next);
		},
	};
}
