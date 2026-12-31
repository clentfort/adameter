import type { Illustration } from './slides';

// A little band of paper-cut characters, each with the same smile.
function Character({ art }: { art: Illustration }) {
	switch (art) {
		case 'baby':
			return (
				<>
					<path
						d="M59 114C34 -10 228 -10 201 114"
						fill="none"
						strokeWidth="14"
					/>
					<circle cx="130" cy="110" fill="#ffb779" r="68" />
					<path
						d="M112 66c42 6 46-45 19-44-23 1-13 25 0 15"
						fill="none"
						strokeWidth="7"
					/>
					{[0, 1].map((side) => (
						<g
							key={side}
							transform={side ? 'translate(260 0) scale(-1 1)' : undefined}
						>
							<rect
								fill="#ff8bb7"
								height="54"
								rx="17"
								width="36"
								x="39"
								y="91"
							/>
							<rect
								fill="#bda6ff"
								height="70"
								rx="10"
								width="21"
								x="57"
								y="83"
							/>
						</g>
					))}
				</>
			);
		case 'cake':
			return (
				<>
					<path d="M120 45h20v42h-20z" fill="#fff9ee" />
					<path d="M130 42q-21-5 1-33 20 29-1 33Z" fill="#ffdb57" />
					<rect fill="#ffb779" height="107" rx="18" width="154" x="53" y="70" />
					<path
						d="M52 96q17 16 32 0t30 0t30 0t30 0t34 0V80q0-14-17-14H69q-17 0-17 14Z"
						fill="#ff8bb7"
					/>
					<path d="M40 178h180" strokeWidth="9" />
				</>
			);
		case 'diaper':
			return (
				<>
					<path d="M42 54h176q3 116-72 118h-32Q39 170 42 54Z" fill="#fff9ee" />
					<path
						d="M42 81h176M49 111q49 9 44 55m118-55q-49 9-44 55"
						fill="none"
					/>
					<path
						d="M42 64h38q16 13 0 26H42ZM218 64h-38q-16 13 0 26h38Z"
						fill="#76e3ce"
					/>
				</>
			);
		case 'bottle':
			return (
				<>
					<path
						d="M88 64q2-23 27-25V24a15 15 0 0 1 30 0v15q25 2 27 25"
						fill="#ffb779"
					/>
					<rect fill="#fff9ee" height="113" rx="27" width="112" x="74" y="72" />
					<rect fill="#ff8bb7" height="24" rx="9" width="108" x="76" y="57" />
					<path d="M77 151h17m-15 13h8" />
				</>
			);
		case 'moon':
			return (
				<path d="M176 29A83 83 0 1 0 208 149Q118 137 176 29Z" fill="#ffdb57" />
			);
		case 'tooth':
			return (
				<path
					d="M130 47C92 15 27 55 68 123C85 199 110 192 115 162Q130 126 145 162C150 192 175 199 192 123C233 55 168 15 130 47Z"
					fill="#fff9ee"
				/>
			);
		case 'star':
			return (
				<path
					d="M118 25q12-22 24 0l20 42 48 6q28 4 8 24l-34 32 8 45q5 28-20 15l-42-23-42 23q-25 13-20-15l8-45-34-32q-20-20 8-24l48-6Z"
					fill="#ffdb57"
				/>
			);
	}
}

export function Art({ art }: { art: Illustration }) {
	return (
		<svg
			aria-hidden="true"
			fill="#24164b"
			stroke="#24164b"
			strokeLinecap="round"
			strokeLinejoin="round"
			strokeWidth="5"
			viewBox="0 0 260 210"
		>
			<g fill="#fff9ee" strokeWidth="3">
				<path d="M37 9q0 23 19 23-19 0-19 23 0-23-19-23 19 0 19-23ZM218 141q0 27 23 27-23 0-23 27 0-27-23-27 23 0 23-27Z" />
			</g>
			<path
				d="M203 50l10-17m3 32 19-5M55 150l-20 10m35 4-10 18"
				fill="none"
				strokeWidth="7"
			/>
			<g transform="rotate(-8 130 105)">
				<Character art={art} />
				<g
					transform={
						art === 'moon'
							? 'translate(-17 -6)'
							: art === 'tooth'
								? 'translate(0 -20)'
								: art === 'cake'
									? 'translate(0 14)'
									: undefined
					}
				>
					<g fill="#ff7292" stroke="none">
						<ellipse cx="96" cy="123" rx="10" ry="6" />
						<ellipse cx="164" cy="123" rx="10" ry="6" />
					</g>
					{art === 'moon' ? (
						<path d="M97 105q7 12 14 0m38 0q7 12 14 0" fill="none" />
					) : (
						<g stroke="none">
							<ellipse cx="105" cy="108" rx="6" ry="9" />
							<ellipse cx="155" cy="108" rx="6" ry="9" />
						</g>
					)}
					<path d="M120 121q10 16 20 0" fill="none" />
				</g>
			</g>
		</svg>
	);
}
