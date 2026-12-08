/**
 * The file behind "Put a shortcut to my writing on the Desktop".
 *
 * Pure, with no VS Code imports, so each platform's format is unit tested
 * without needing that platform. Each one is the operating system's own way to
 * keep a link as a file: double-clicked, the system hands the link to VS Code,
 * which opens the writing.
 */

export interface ShortcutFile {
	readonly fileName: string
	readonly contents: string
	/** A Linux desktop entry only runs once it is marked as allowed to. */
	readonly executable: boolean
}

/** The address that opens the writing, for the VS Code build that is running. */
export function openWritingLink(uriScheme: string, extensionId: string): string {
	return `${uriScheme}://${extensionId.toLowerCase()}/open`
}

export function shortcutFile(platform: NodeJS.Platform, link: string, name: string): ShortcutFile {
	switch (platform) {
		case "darwin":
			// A .webloc can be dragged to the right-hand end of the Dock.
			return {
				fileName: `${name}.webloc`,
				executable: false,
				contents: [
					'<?xml version="1.0" encoding="UTF-8"?>',
					'<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
					'<plist version="1.0">',
					"<dict>",
					"\t<key>URL</key>",
					`\t<string>${escapeXml(link)}</string>`,
					"</dict>",
					"</plist>",
					"",
				].join("\n"),
			}
		case "win32":
			// A .url can be pinned to Start or dragged to the taskbar.
			return {
				fileName: `${name}.url`,
				executable: false,
				contents: ["[InternetShortcut]", `URL=${link}`, ""].join("\r\n"),
			}
		default:
			return {
				fileName: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.desktop`,
				executable: true,
				contents: [
					"[Desktop Entry]",
					"Type=Application",
					`Name=${name}`,
					`Exec=xdg-open ${link}`,
					"Icon=accessories-text-editor",
					"Terminal=false",
					"",
				].join("\n"),
			}
	}
}

function escapeXml(text: string): string {
	return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}
