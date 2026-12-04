import * as path from "path"
import MarkdownIt from "markdown-it"
import { findTitleSource } from "../library/naming"
import { toPlainText } from "../stats/wordCount"
import { stripFrontMatter } from "./markdownText"

/**
 * The text behind "Save as plain text" and "Save a copy as Markdown".
 *
 * Pure functions with no VS Code imports, so every rule here is unit tested.
 * The commands in `handoff.ts` only choose where the result goes.
 */

/** Only used to find pictures, never to produce output, so its options match `render.ts`. */
const parser = new MarkdownIt({ html: false, linkify: true })

/** The kinds of file a picture link may be copied from. Anything else stays a link. */
const PICTURE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".avif", ".bmp", ".tif", ".tiff"])

/** True when the piece opens with a settings block. */
export function hasSettingsBlock(markdown: string): boolean {
	return stripFrontMatter(markdown) !== markdown
}

/** The `title:` line from the settings block, if there is one. */
export function settingsTitle(markdown: string): string | undefined {
	const match = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/.exec(markdown)
	if (!match) {
		return undefined
	}
	const line = /^title:[ \t]*(.+?)[ \t]*$/m.exec(match[1])
	if (!line) {
		return undefined
	}
	const title = line[1].replace(/^(["'])(.*)\1$/, "$2").trim()
	return title || undefined
}

/**
 * The words of a piece for a `.txt` file.
 *
 * The same conversion as "Copy as plain text", with one addition: a piece whose
 * title lives only in its settings block gets that title as its first line. A
 * piece titled by a heading already starts with it, and a piece titled by its
 * opening sentence would only see that sentence twice, so neither is changed.
 */
export function plainTextFile(markdown: string): string {
	const body = toPlainText(markdown)
	const source = findTitleSource(markdown)
	const titledByHeading = source?.kind === "heading" || source?.kind === "setext"
	const title = titledByHeading ? undefined : settingsTitle(markdown)
	const text = title && !body.startsWith(title) ? `${title}\n\n${body}` : body
	return `${text}\n`
}

/**
 * The bytes of a text file.
 *
 * On Windows a byte order mark goes first. Without it, older copies of Notepad
 * and several submission forms read the file as the wrong alphabet, and every
 * curly quote and accented letter turns into a jumble of symbols. Elsewhere
 * the mark would be a stray invisible character, so it is left out.
 */
export function encodeTextFile(text: string, platform: NodeJS.Platform): Uint8Array {
	const encoded = new TextEncoder().encode(text)
	if (platform !== "win32") {
		return encoded
	}
	const withMark = new Uint8Array(encoded.length + 3)
	withMark.set([0xef, 0xbb, 0xbf], 0)
	withMark.set(encoded, 3)
	return withMark
}

/**
 * The Markdown for a clean copy, with or without the settings block.
 *
 * Kept is the default because Ghost, Hugo, Jekyll, and Astro all read it. Left
 * out, the blank lines it leaves behind go too, so the copy starts with words.
 */
export function markdownCopy(markdown: string, keepSettings: boolean): string {
	if (keepSettings) {
		return markdown
	}
	return stripFrontMatter(markdown).replace(/^(?:[ \t]*\r?\n)+/, "")
}

/** A picture address that points at a file beside the piece rather than at a website. */
export function isLocalPicture(src: string): boolean {
	if (!src || src.startsWith("#") || src.startsWith("/") || src.startsWith("\\")) {
		return false
	}
	// Any scheme (https:, data:, file:, a Windows drive letter's C:) is not a
	// plain address relative to the piece.
	return !/^[a-z][a-z0-9+.-]*:/i.test(src)
}

/** The address of every picture in the piece, as the renderer reads it, in order and without repeats. */
export function pictureAddresses(markdown: string): string[] {
	const found: string[] = []
	const visit = (tokens: ReturnType<MarkdownIt["parse"]>): void => {
		for (const token of tokens) {
			if (token.type === "image") {
				const src = token.attrGet("src")
				if (src && !found.includes(src)) {
					found.push(src)
				}
			}
			if (token.children) {
				visit(token.children)
			}
		}
	}
	visit(parser.parse(stripFrontMatter(markdown), {}))
	return found
}

/** One picture to bring along with a Markdown copy. */
export interface PictureCopy {
	/** The address exactly as the renderer reads it, used to find the links to rewrite. */
	readonly address: string
	/** Where the picture is, relative to the piece's own folder. */
	readonly from: string
	/** Where it goes, relative to the saved copy's folder. */
	readonly to: string
	/** The new address written into the copy. */
	readonly link: string
}

/**
 * Which local pictures to copy, and where each one goes.
 *
 * Every picture lands in one folder beside the saved copy, so the copy can be
 * moved, zipped, or uploaded as a single unit. Two pictures with the same name
 * from different places are numbered rather than overwriting each other.
 *
 * An address that climbs out of the piece's folder (`../`) is left out. It
 * may well be a real picture, but a downloaded piece could otherwise point at
 * any file on the computer and have it copied somewhere the writer then
 * shares. Pictures outside the folder stay as links, as hosted ones do.
 */
export function planPictureCopies(addresses: readonly string[], folderName: string): PictureCopy[] {
	const plans: PictureCopy[] = []
	const usedNames = new Set<string>()

	for (const address of addresses) {
		if (!isLocalPicture(address)) {
			continue
		}
		let from: string
		try {
			from = decodeURI(address.split(/[?#]/)[0])
		} catch {
			continue
		}
		const normalised = path.posix.normalize(from.replace(/\\/g, "/"))
		if (normalised.startsWith("../") || normalised === ".." || path.posix.isAbsolute(normalised)) {
			continue
		}
		if (!PICTURE_EXTENSIONS.has(path.posix.extname(normalised).toLowerCase())) {
			continue
		}

		const name = uniqueName(path.posix.basename(normalised), usedNames)
		usedNames.add(name.toLowerCase())
		const to = `${folderName}/${name}`
		plans.push({ address, from: normalised, to, link: encodeURI(to) })
	}
	return plans
}

function uniqueName(name: string, used: ReadonlySet<string>): string {
	if (!used.has(name.toLowerCase())) {
		return name
	}
	const extension = path.posix.extname(name)
	const stem = name.slice(0, name.length - extension.length)
	for (let number = 2; ; number++) {
		const candidate = `${stem} ${number}${extension}`
		if (!used.has(candidate.toLowerCase())) {
			return candidate
		}
	}
}

/**
 * The copy with each moved picture's address rewritten.
 *
 * Addresses are matched by what the renderer makes of them, not by their
 * spelling, so `my%20photo.png`, `<my photo.png>`, and a reference written at
 * the bottom of the piece are all found. Only the address changes: the
 * description, any title, and everything around them are left exactly as typed.
 */
export function rewritePictureLinks(markdown: string, plans: readonly PictureCopy[]): string {
	if (plans.length === 0) {
		return markdown
	}
	const byAddress = new Map(plans.map((plan) => [plan.address, plan.link]))
	const replacement = (destination: string): string | undefined => {
		const bare = destination.startsWith("<") && destination.endsWith(">") ? destination.slice(1, -1) : destination
		return byAddress.get(parser.normalizeLink(bare))
	}

	// An inline picture: ![description](address "optional title")
	const inline = /(!\[(?:[^\]\\]|\\.)*\]\([ \t]*)(<[^>\n]*>|[^\s)]+)/g
	// A reference written elsewhere in the piece: [name]: address "optional title"
	const reference = /^([ ]{0,3}\[(?:[^\]\\]|\\.)+\]:[ \t]*)(<[^>\n]*>|\S+)/gm

	const swap = (whole: string, before: string, destination: string): string => {
		const link = replacement(destination)
		return link === undefined ? whole : `${before}${link}`
	}
	return markdown.replace(inline, swap).replace(reference, swap)
}

/** The folder the pictures go into: named after the saved file, so it is obvious what it belongs to. */
export function picturesFolderName(savedFileName: string): string {
	const stem = savedFileName.replace(/\.(md|markdown)$/i, "")
	return `${stem} pictures`
}
