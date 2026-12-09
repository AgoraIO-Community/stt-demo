import { QRCodeSVG } from "qrcode.react";
import {
	type CSSProperties,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";
import irteLogo from "../assets/irte-logo.svg";
import { isUsableViewerLink, type QrSettings } from "./qr-settings";

export function CaptionWorkspace({
	children,
	settings,
	link,
	onChange,
}: {
	children: ReactNode;
	settings: QrSettings;
	link?: { url: string; expiresAt: number };
	onChange: (value: QrSettings) => void;
}) {
	const [now, setNow] = useState(Date.now);
	const ref = useRef<HTMLDivElement>(null);
	const [bounds, setBounds] = useState({ width: 640, height: 360 });
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(timer);
	}, []);
	useEffect(() => {
		const element = ref.current;
		if (!element || typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(() =>
			setBounds({ width: element.clientWidth, height: element.clientHeight }),
		);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	const top = settings.position === "top";
	const maximum = Math.floor((top ? bounds.height : bounds.width) * 0.45);
	const size = Math.min(top ? settings.height : settings.width, maximum);
	const resize = (next: number) =>
		onChange({
			...settings,
			[top ? "height" : "width"]: Math.max(
				top ? 120 : 160,
				Math.min(maximum, next),
			),
		});
	const usable = isUsableViewerLink(link, now);
	return (
		<div
			className={`caption-workspace qr-${settings.position}`}
			ref={ref}
			data-qr-visible={settings.visible}
			style={{ "--qr-size": `${size}px` } as CSSProperties}
		>
			<div className="workspace-captions">{children}</div>
			{settings.visible ? (
				<>
					<hr
						className="qr-resizer"
						aria-label="调整字幕和二维码区域比例"
						aria-orientation={top ? "horizontal" : "vertical"}
						aria-valuemin={0}
						aria-valuemax={maximum}
						aria-valuenow={size}
						tabIndex={0}
						onKeyDown={(e) => {
							if (
								["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
									e.key,
								)
							) {
								e.preventDefault();
								resize(
									size +
										(["ArrowRight", "ArrowDown"].includes(e.key) ? 10 : -10),
								);
							}
						}}
						onPointerDown={(e) =>
							e.currentTarget.setPointerCapture(e.pointerId)
						}
						onPointerMove={(e) => {
							if (
								!e.currentTarget.hasPointerCapture(e.pointerId) ||
								!ref.current
							)
								return;
							const rect = ref.current.getBoundingClientRect();
							resize(
								top
									? e.clientY - rect.top
									: settings.position === "left"
										? e.clientX - rect.left
										: rect.right - e.clientX,
							);
						}}
					/>
					<aside
						className="qr-activity"
						data-has-qr={usable}
						aria-label="手机字幕二维码"
						style={{ background: `rgba(16,23,34,${settings.opacity / 100})` }}
					>
						<div className="qr-brand">
							{settings.logo ? (
								<img src={settings.logo} alt="活动标志" />
							) : (
								<img src={irteLogo} alt="iRTE 2026" />
							)}
							{settings.titles.slice(0, 2).map((title, index) => (
								<p
									// biome-ignore lint/suspicious/noArrayIndexKey: Four fixed title slots preserve editor state.
									key={`main-${index}`}
									style={{
										fontSize: title.fontSize,
										color: title.color,
										fontWeight: title.bold ? 700 : 400,
										fontStyle: title.italic ? "italic" : "normal",
									}}
								>
									{title.text}
								</p>
							))}
						</div>
						<div className="qr-divider" />
						<div className="qr-code-copy">
							{usable && link ? (
								<div className="qr-code-slot">
									<div className="qr-code">
										<QRCodeSVG
											value={link.url}
											size={192}
											level="M"
											marginSize={4}
											title="扫码观看当前房间实时字幕"
										/>
									</div>
								</div>
							) : (
								<p className="qr-unavailable">
									{link ? "观看链接已过期，等待更新" : "等待房间观看链接"}
								</p>
							)}
							{settings.titles.slice(2).map((title, index) => (
								<p
									// biome-ignore lint/suspicious/noArrayIndexKey: Four fixed title slots preserve editor state.
									key={`sub-${index}`}
									style={{
										fontSize: title.fontSize,
										color: title.color,
										fontWeight: title.bold ? 700 : 400,
										fontStyle: title.italic ? "italic" : "normal",
									}}
								>
									{title.text}
								</p>
							))}
						</div>
					</aside>
				</>
			) : null}
		</div>
	);
}
