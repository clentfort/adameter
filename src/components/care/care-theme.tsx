'use client';

import { useEffect } from 'react';
import styles from './care-theme.module.css';

/** Applies the preview's colors to the page for as long as it is mounted. */
export default function CareTheme() {
	useEffect(() => {
		// Chrome on Android keeps the page size when the keyboard opens, which
		// hides the lower half of a dialog. Resize instead, so Save stays visible.
		// The page has more than one of these tags and the last one applies.
		const viewports = [
			...document.querySelectorAll<HTMLMetaElement>('meta[name="viewport"]'),
		].map((element) => ({ content: element.content, element }));
		for (const { content, element } of viewports) {
			element.content = `${content}, interactive-widget=resizes-content`;
		}
		return () => {
			for (const { content, element } of viewports) element.content = content;
		};
	}, []);

	return <span aria-hidden="true" className={styles.theme} />;
}
