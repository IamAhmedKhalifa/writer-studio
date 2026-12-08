import * as fs from "fs/promises"
import * as os from "os"
import * as path from "path"
import * as vscode from "vscode"
import { extractTitle } from "../library/naming"
import { toPlainText } from "../stats/wordCount"
import { strings } from "../ui/strings"
import {
	encodeTextFile,
	hasSettingsBlock,
	isLocalPicture,
	markdownCopy,
	pictureAddresses,
	picturesFolderName,
	planPictureCopies,
	plainTextFile,
	rewritePictureLinks,
} from "./exportFormats"
import { stripFrontMatter } from "./markdownText"
import { remoteImageHosts, renderForPasting, renderPage } from "./render"
import { copyRichText, formattingWasRemoved } from "./richClipboard"

/** `a.com`, `a.com and b.com`, `a.com, b.com and c.com`. */
function listPlaces(places: readonly string[]): string {
	if (places.length <= 1) {
		return places[0] ?? ""
	}
	return `${places.slice(0, -1).join(", ")} and ${places[places.length - 1]}`
}

/** The formats offered by "Save a copy as…". */
export type SaveFormat = "webPage" | "plainText" | "markdown"

const SAVE_FORMATS: readonly SaveFormat[] = ["webPage", "plainText", "markdown"]

/** Remembered so the format a writer uses most is the one already highlighted. */
const LAST_FORMAT_KEY = "writersStudio.lastSaveFormat"

/**
 * Getting finished work out of the app: onto the clipboard, or into a file
 * the writer can hand to somebody.
 */
export class Handoff {
	constructor(
		private readonly extensionUri: vscode.Uri,
		private readonly memory: vscode.Memento,
	) {}

	/** Formatted text, ready to paste into a blog, newsletter, or document. */
	async copyForWebsite(): Promise<void> {
		const document = this.activeDocument()
		if (!document) {
			return
		}

		const markdown = document.getText()
		const html = renderForPasting(markdown)

		// The rich copy can render the document in a web view. In a folder the
		// writer has not vouched for, fall straight through to the plain path
		// rather than rendering its contents at all.
		const plain = toPlainText(markdown)
		const rich = vscode.workspace.isTrusted ? await copyRichText(html, plain) : false
		if (rich) {
			void vscode.window.showInformationMessage(strings.handoff.copiedHtml)
			// Checked after the message, so the copy never waits on it.
			void formattingWasRemoved(plain).then((removed) => {
				if (removed) {
					void vscode.window.showWarningMessage(strings.handoff.formattingRemoved)
				}
			})
			return
		}

		// Falling back to the markup itself, which still pastes correctly into
		// the HTML view that every blogging tool provides.
		await vscode.env.clipboard.writeText(html)
		void vscode.window.showInformationMessage(strings.handoff.copiedHtmlAsMarkup)
	}

	/** The words with every formatting mark removed. */
	async copyAsPlainText(): Promise<void> {
		const document = this.activeDocument()
		if (!document) {
			return
		}
		await vscode.env.clipboard.writeText(toPlainText(document.getText()))
		void vscode.window.showInformationMessage(strings.handoff.copiedPlain)
	}

	/**
	 * The piece as Markdown, for GitHub, Notion, or a site with a Markdown mode.
	 *
	 * The settings block is left out: everywhere this is pasted would show it
	 * as text. A writer who wants it keeps it by saving a copy instead.
	 */
	async copyAsMarkdown(): Promise<void> {
		const document = this.activeDocument()
		if (!document) {
			return
		}
		await vscode.env.clipboard.writeText(markdownCopy(document.getText(), false))
		void vscode.window.showInformationMessage(strings.handoff.copiedMarkdown)
	}

	/**
	 * One menu item for every kind of file, with the format used last time at
	 * the top. Five separate "Save as" items would have doubled the right-click
	 * menu for something most writers do now and then.
	 */
	async saveCopy(target?: unknown): Promise<void> {
		const document = await this.targetDocument(target)
		if (!document) {
			return
		}

		const last = this.memory.get<SaveFormat>(LAST_FORMAT_KEY)
		const ordered = last && SAVE_FORMATS.includes(last) ? [last, ...SAVE_FORMATS.filter((f) => f !== last)] : SAVE_FORMATS
		const labels: Record<SaveFormat, { label: string; detail: string }> = {
			webPage: { label: strings.handoff.formatWebPage, detail: strings.handoff.formatWebPageDetail },
			plainText: { label: strings.handoff.formatPlainText, detail: strings.handoff.formatPlainTextDetail },
			markdown: { label: strings.handoff.formatMarkdown, detail: strings.handoff.formatMarkdownDetail },
		}
		const picked = await vscode.window.showQuickPick(
			ordered.map((format) => ({
				format,
				...labels[format],
				description: format === last ? strings.handoff.usedLastTime : undefined,
			})),
			{ title: strings.handoff.saveCopyTitle },
		)
		if (!picked) {
			return
		}

		switch (picked.format) {
			case "webPage":
				return this.saveWebPage(document)
			case "plainText":
				return this.savePlainText(document)
			case "markdown":
				return this.saveMarkdown(document)
		}
	}

	/** A single styled file that opens in any web browser. */
	async exportAsWebPage(target?: unknown): Promise<void> {
		const document = await this.targetDocument(target)
		if (document) {
			await this.saveWebPage(document)
		}
	}

	/** A `.txt` file with the words and none of the marks. */
	async exportAsPlainText(target?: unknown): Promise<void> {
		const document = await this.targetDocument(target)
		if (document) {
			await this.savePlainText(document)
		}
	}

	/** A clean Markdown copy for somewhere else, pictures included. */
	async exportAsMarkdown(target?: unknown): Promise<void> {
		const document = await this.targetDocument(target)
		if (document) {
			await this.saveMarkdown(document)
		}
	}

	/** Side-by-side view of the finished piece. */
	async showPreview(): Promise<void> {
		if (!this.activeDocument()) {
			return
		}
		await vscode.commands.executeCommand("markdown.showPreviewToSide")
	}

	private async saveWebPage(document: vscode.TextDocument): Promise<void> {
		await this.remember("webPage")
		const markdown = document.getText()
		const target = await vscode.window.showSaveDialog({
			defaultUri: this.besideThePiece(document, ".html"),
			filters: { "Web page": ["html"] },
			saveLabel: strings.handoff.saveLabel,
			title: strings.handoff.saveTitle,
		})
		if (!target) {
			return
		}

		try {
			const css = await this.readExportStyles()
			const page = renderPage(markdown, this.titleOf(document), css)
			await vscode.workspace.fs.writeFile(target, new TextEncoder().encode(page))

			// An exported page is meant to be one self-contained file. A picture
			// stored on somebody else's website is the one thing that breaks that
			// promise, and the writer is the only person who can decide whether
			// that matters, so they are told rather than left to find out.
			const places = remoteImageHosts(markdown)
			const name = path.basename(target.fsPath)
			void vscode.window.showInformationMessage(
				places.length > 0
					? strings.handoff.exportedNeedsInternet(name, listPlaces(places))
					: strings.handoff.exported(name),
			)
		} catch {
			void vscode.window.showErrorMessage(strings.handoff.exportFailed)
		}
	}

	private async savePlainText(document: vscode.TextDocument): Promise<void> {
		await this.remember("plainText")
		const target = await vscode.window.showSaveDialog({
			defaultUri: this.besideThePiece(document, ".txt"),
			filters: { [strings.handoff.plainFileFilter]: ["txt"] },
			saveLabel: strings.handoff.plainSaveLabel,
			title: strings.handoff.plainSaveTitle,
		})
		if (!target) {
			return
		}

		try {
			const bytes = encodeTextFile(plainTextFile(document.getText()), process.platform)
			await vscode.workspace.fs.writeFile(target, bytes)
			void vscode.window.showInformationMessage(strings.handoff.exported(path.basename(target.fsPath)))
		} catch {
			void vscode.window.showErrorMessage(strings.handoff.exportFailed)
		}
	}

	private async saveMarkdown(document: vscode.TextDocument): Promise<void> {
		await this.remember("markdown")
		const markdown = document.getText()

		let keepSettings = true
		if (hasSettingsBlock(markdown)) {
			const choice = await vscode.window.showQuickPick(
				[
					{ keep: true, label: strings.handoff.keepSettings, detail: strings.handoff.keepSettingsDetail },
					{ keep: false, label: strings.handoff.leaveOutSettings, detail: strings.handoff.leaveOutSettingsDetail },
				],
				{ title: strings.handoff.settingsPickTitle },
			)
			if (!choice) {
				return
			}
			keepSettings = choice.keep
		}

		const target = await vscode.window.showSaveDialog({
			defaultUri: await this.outsideTheLibrary(document, ".md"),
			filters: { [strings.handoff.markdownFileFilter]: ["md"] },
			saveLabel: strings.handoff.markdownSaveLabel,
			title: strings.handoff.markdownSaveTitle,
		})
		if (!target) {
			return
		}
		// The save dialog's own "Replace?" question reads as harmless here, but
		// saying yes would overwrite the writer's piece with a copy of itself,
		// minus its settings if they chose to leave them out.
		if (!document.isUntitled && samePath(target.fsPath, document.uri.fsPath)) {
			void vscode.window.showWarningMessage(strings.handoff.sameAsOriginal)
			return
		}

		try {
			const name = path.basename(target.fsPath)
			const folder = picturesFolderName(name)
			const addresses = pictureAddresses(markdown)
			const localCount = addresses.filter(isLocalPicture).length
			const copied = document.isUntitled
				? []
				: await this.copyPictures(
						planPictureCopies(addresses, folder),
						path.dirname(document.uri.fsPath),
						path.dirname(target.fsPath),
					)

			const text = rewritePictureLinks(markdownCopy(markdown, keepSettings), copied)
			await vscode.workspace.fs.writeFile(target, new TextEncoder().encode(text))

			const parts = [
				copied.length > 0
					? strings.handoff.savedWithPictures(name, copied.length, folder)
					: strings.handoff.exported(name),
			]
			if (localCount > copied.length) {
				parts.push(strings.handoff.picturesNotCopied(localCount - copied.length))
			}
			const places = remoteImageHosts(stripFrontMatter(markdown))
			if (places.length > 0) {
				parts.push(strings.handoff.picturesStayOnline(listPlaces(places)))
			}
			void vscode.window.showInformationMessage(parts.join(" "))
		} catch {
			void vscode.window.showErrorMessage(strings.handoff.exportFailed)
		}
	}

	/**
	 * Copies each planned picture, and returns the ones that made it.
	 *
	 * A picture is only copied when it is an ordinary file that really sits
	 * inside the piece's folder once links are followed. A symlink could
	 * otherwise smuggle any file on the computer into a folder the writer is
	 * about to upload or send.
	 */
	private async copyPictures(
		plans: ReturnType<typeof planPictureCopies>,
		pieceFolder: string,
		targetFolder: string,
	): Promise<ReturnType<typeof planPictureCopies>> {
		const copied: ReturnType<typeof planPictureCopies> = []
		let realPieceFolder: string
		try {
			realPieceFolder = await fs.realpath(pieceFolder)
		} catch {
			return copied
		}

		for (const plan of plans) {
			const source = path.join(pieceFolder, ...plan.from.split("/"))
			try {
				const stat = await fs.lstat(source)
				if (!stat.isFile()) {
					continue
				}
				const real = await fs.realpath(source)
				const relative = path.relative(realPieceFolder, real)
				if (relative.startsWith("..") || path.isAbsolute(relative)) {
					continue
				}
				const destination = path.join(targetFolder, ...plan.to.split("/"))
				if (samePath(destination, source)) {
					continue
				}
				await fs.mkdir(path.dirname(destination), { recursive: true })
				await fs.copyFile(source, destination)
				copied.push(plan)
			} catch {
				// A missing or unreadable picture keeps its old link and is
				// counted in the message, rather than stopping the whole copy.
			}
		}
		return copied
	}

	/**
	 * The piece to act on: the one right-clicked in the sidebar or the editor,
	 * or the one open in front of the writer.
	 *
	 * Nothing here changes the piece, so it need not be in the library; it only
	 * has to be a piece of writing.
	 */
	private async targetDocument(target: unknown): Promise<vscode.TextDocument | undefined> {
		const uri =
			target instanceof vscode.Uri
				? target
				: (target as { entry?: { uri?: unknown } } | undefined)?.entry?.uri instanceof vscode.Uri
					? ((target as { entry: { uri: vscode.Uri } }).entry.uri)
					: undefined
		if (!uri) {
			return this.activeDocument()
		}
		if (!/\.(md|markdown)$/i.test(uri.path)) {
			void vscode.window.showInformationMessage(strings.handoff.notWriting)
			return undefined
		}
		return vscode.workspace.openTextDocument(uri)
	}

	private activeDocument(): vscode.TextDocument | undefined {
		const editor = vscode.window.activeTextEditor
		if (!editor) {
			void vscode.window.showInformationMessage(strings.handoff.nothingOpen)
			return undefined
		}
		if (editor.document.languageId !== "markdown") {
			void vscode.window.showInformationMessage(strings.handoff.notWriting)
			return undefined
		}
		return editor.document
	}

	private async remember(format: SaveFormat): Promise<void> {
		await this.memory.update(LAST_FORMAT_KEY, format)
	}

	private titleOf(document: vscode.TextDocument): string {
		return extractTitle(document.getText()) ?? this.baseName(document)
	}

	private baseName(document: vscode.TextDocument): string {
		if (document.isUntitled) {
			return extractTitle(document.getText()) ?? "Untitled"
		}
		const fileName = path.basename(document.uri.fsPath)
		return fileName.slice(0, fileName.length - path.extname(fileName).length)
	}

	/** Next to the piece, as the web page has always been. */
	private besideThePiece(document: vscode.TextDocument, extension: string): vscode.Uri {
		const folder = document.isUntitled ? os.homedir() : path.dirname(document.uri.fsPath)
		return vscode.Uri.file(path.join(folder, `${safeFileName(this.baseName(document))}${extension}`))
	}

	/**
	 * The Desktop, or the home folder without one. A Markdown copy saved next
	 * to the piece would land in the writing folder and appear in the list as a
	 * second piece with the same title, which is the opposite of a copy for
	 * somewhere else.
	 */
	private async outsideTheLibrary(document: vscode.TextDocument, extension: string): Promise<vscode.Uri> {
		const desktop = path.join(os.homedir(), "Desktop")
		let folder = os.homedir()
		try {
			if ((await fs.stat(desktop)).isDirectory()) {
				folder = desktop
			}
		} catch {
			// No Desktop: the home folder will do.
		}
		return vscode.Uri.file(path.join(folder, `${safeFileName(this.baseName(document))}${extension}`))
	}

	private async readExportStyles(): Promise<string> {
		const uri = vscode.Uri.joinPath(this.extensionUri, "media", "writer-export.css")
		try {
			return new TextDecoder().decode(await vscode.workspace.fs.readFile(uri))
		} catch {
			// A page without styling is still a usable page.
			return ""
		}
	}
}

/** A title that can be used as a file name on every system. */
function safeFileName(name: string): string {
	const printable = [...name].map((character) => (character.charCodeAt(0) < 32 ? " " : character)).join("")
	return printable.replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim() || "Untitled"
}

/** Paths compared the way the file system will, ignoring case where it does. */
function samePath(a: string, b: string): boolean {
	const left = path.resolve(a)
	const right = path.resolve(b)
	return process.platform === "linux" ? left === right : left.toLowerCase() === right.toLowerCase()
}
