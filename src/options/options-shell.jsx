import {
	CheckIcon,
	CodeIcon,
	DotFilledIcon,
	GlobeIcon,
	LayersIcon,
	MixerHorizontalIcon,
	ReloadIcon,
	TokensIcon,
	VideoIcon,
} from "@radix-ui/react-icons";
import { Heading, Spinner, Text } from "@radix-ui/themes";
import { Tabs } from "radix-ui";
import { Fragment, useRef } from "react";

import { Button, StatusBanner } from "./components.jsx";

const SECTIONS = [
	{
		value: "setup",
		label: "Translation",
		icon: GlobeIcon,
		group: "Preferences",
	},
	{ value: "appearance", label: "Appearance", icon: TokensIcon },
	{ value: "subtitles", label: "YouTube subtitles", icon: VideoIcon },
	{
		value: "prompts",
		label: "Prompts",
		icon: CodeIcon,
		group: "More settings",
	},
	{ value: "advanced", label: "Advanced", icon: MixerHorizontalIcon },
];

function SettingsNavigation({ activeTab, onNavigate }) {
	return (
		<div className="settings-rail">
			<div className="brand">
				<img
					src={chrome.runtime.getURL("icons/icon-48.png")}
					width="34"
					height="34"
					alt=""
				/>
				<p>Pi Translator</p>
			</div>
			<Tabs.List aria-label="Settings sections" className="tab-list">
				{SECTIONS.map(({ value, label, icon: Icon, group }) => (
					<Fragment key={value}>
						{group && (
							<span className="section-group" aria-hidden="true">
								{group}
							</span>
						)}
						<Tabs.Trigger
							className="tab-trigger"
							data-tab={value}
							value={value}
						>
							<Icon aria-hidden="true" />
							{label}
						</Tabs.Trigger>
					</Fragment>
				))}
			</Tabs.List>
			<select
				aria-label="Settings section"
				className="native-select"
				id="settings-section"
				onChange={(event) => onNavigate(event.target.value)}
				value={activeTab}
			>
				{SECTIONS.map(({ value, label }) => (
					<option key={value} value={value}>
						{label}
					</option>
				))}
			</select>
			<div className="rail-version">
				<LayersIcon aria-hidden="true" /> Pi Translator · v
				{chrome.runtime.getManifest().version}
			</div>
		</div>
	);
}

function DiscardButton({ disabled, onDiscard }) {
	const dialog = useRef(null);
	return (
		<>
			<Button
				color="gray"
				disabled={disabled}
				id="discard-button"
				onClick={() => dialog.current.showModal()}
				type="button"
				variant="ghost"
			>
				Discard
			</Button>
			<dialog
				aria-labelledby="discard-title"
				aria-describedby="discard-description"
				className="discard-dialog"
				ref={dialog}
			>
				<Heading as="h2" id="discard-title" size="4">
					Discard unsaved changes?
				</Heading>
				<p id="discard-description">
					Restore saved settings in all sections. Credentials and permissions
					will not change.
				</p>
				<div className="auth-dialog-actions">
					<Button
						color="gray"
						onClick={() => dialog.current.close()}
						type="button"
						variant="surface"
					>
						Keep editing
					</Button>
					<Button
						color="red"
						highContrast
						onClick={() => {
							dialog.current.close();
							onDiscard();
							document.getElementById("save-button").focus();
						}}
						type="button"
					>
						Discard changes
					</Button>
				</div>
			</dialog>
		</>
	);
}

function SaveBar({
	activeTab,
	banner,
	dirty,
	loaded,
	loadError,
	onDiscard,
	saving,
	testing,
}) {
	return (
		<header className="page-header">
			<Heading as="h1" id="settings-heading" tabIndex={-1} size="7">
				{SECTIONS.find(({ value }) => value === activeTab).label}
			</Heading>
			<div className="save-bar">
				<div className="save-bar-main">
					<Text
						as="span"
						aria-live="polite"
						className="save-state"
						color={dirty ? "amber" : "gray"}
						id="save-state"
						size="2"
					>
						{!loaded ? (
							loadError ? (
								<>
									<ReloadIcon aria-hidden="true" /> Settings unavailable
								</>
							) : (
								<>
									<Spinner size="1" /> Loading settings…
								</>
							)
						) : dirty ? (
							<>
								<DotFilledIcon aria-hidden="true" /> Unsaved changes
							</>
						) : (
							<>
								<CheckIcon aria-hidden="true" /> No unsaved changes
							</>
						)}
					</Text>
					<div className="save-bar-actions">
						{loadError ? (
							<Button
								highContrast
								onClick={() => globalThis.location.reload()}
								type="button"
							>
								Retry loading
							</Button>
						) : (
							<>
								{dirty && (
									<DiscardButton
										disabled={saving || testing}
										onDiscard={onDiscard}
									/>
								)}
								<Button
									disabled={!loaded || saving || testing}
									id="save-button"
									size="3"
									type="submit"
									color={dirty ? undefined : "gray"}
									variant={dirty ? "solid" : "surface"}
								>
									{saving && <Spinner size="1" />}Save changes
								</Button>
							</>
						)}
					</div>
				</div>
				<StatusBanner banner={banner} />
			</div>
		</header>
	);
}

export { SaveBar, SettingsNavigation };
