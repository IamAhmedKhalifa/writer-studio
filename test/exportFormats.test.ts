import * as assert from "node:assert/strict"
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
	settingsTitle,
} from "../src/markdown/exportFormats"

describe("saving a copy in other formats", () => {
	describe("plain text", () => {
		it("keeps the words and drops the marks", () => {
			const text = plainTextFile("# A title\n\nSome **bold** and *italic* words.\n")
			assert.equal(text, "A title\n\nSome bold and italic words.\n")
		})

		it("puts a title kept only in the settings at the top", () => {
			const text = plainTextFile("---\ntitle: \"Pricing your work\"\n---\n\nThe first sentence.\n")
			assert.equal(text, "Pricing your work\n\nThe first sentence.\n")
		})

		it("does not add the settings title when a heading already gives one", () => {
			const text = plainTextFile("---\ntitle: Old name\n---\n\n# New name\n\nBody.\n")
			assert.ok(!text.includes("Old name"), text)
			assert.ok(text.startsWith("New name"), text)
		})

		it("never shows the settings block itself", () => {
			const text = plainTextFile("---\ntitle: T\ntags: [a, b]\n---\n\nBody.\n")
			assert.ok(!text.includes("tags"), text)
			assert.ok(!text.includes("---"), text)
		})

		it("marks the file as UTF-8 for Notepad on Windows only", () => {
			const windows = encodeTextFile("“Hi”", "win32")
			assert.deepEqual([...windows.slice(0, 3)], [0xef, 0xbb, 0xbf])
			assert.equal(new TextDecoder().decode(windows.slice(3)), "“Hi”")

			const mac = encodeTextFile("“Hi”", "darwin")
			assert.notEqual(mac[0], 0xef)
			assert.equal(new TextDecoder().decode(mac), "“Hi”")
		})
	})

	describe("the settings block", () => {
		const piece = "---\ntitle: A piece\ndate: 2026-12-04\n---\n\n# A piece\n\nBody.\n"

		it("is found when present", () => {
			assert.equal(hasSettingsBlock(piece), true)
			assert.equal(hasSettingsBlock("# No settings\n"), false)
			assert.equal(settingsTitle(piece), "A piece")
			assert.equal(settingsTitle("# No settings\n"), undefined)
		})

		it("is kept by default", () => {
			assert.equal(markdownCopy(piece, true), piece)
		})

		it("can be left out, without leaving blank lines at the top", () => {
			assert.equal(markdownCopy(piece, false), "# A piece\n\nBody.\n")
		})
	})

	describe("pictures", () => {
		it("tells local pictures from hosted ones", () => {
			assert.equal(isLocalPicture("photo.png"), true)
			assert.equal(isLocalPicture("images/photo.png"), true)
			assert.equal(isLocalPicture("https://example.com/photo.png"), false)
			assert.equal(isLocalPicture("data:image/png;base64,AAAA"), false)
			assert.equal(isLocalPicture("/Users/someone/photo.png"), false)
			assert.equal(isLocalPicture("C:\\photo.png"), false)
		})

		it("finds pictures written inline and by reference, but not ones inside code", () => {
			const markdown = [
				"![One](one.png)",
				"",
				"![Two][two]",
				"",
				"```",
				"![Not a picture](code.png)",
				"```",
				"",
				"[two]: images/two.jpg",
			].join("\n")
			assert.deepEqual(pictureAddresses(markdown), ["one.png", "images/two.jpg"])
		})

		it("puts every picture in one folder named after the copy", () => {
			const folder = picturesFolderName("Pricing.md")
			assert.equal(folder, "Pricing pictures")
			const plans = planPictureCopies(["a.png", "images/b.jpg"], folder)
			assert.deepEqual(
				plans.map((plan) => [plan.from, plan.to, plan.link]),
				[
					["a.png", "Pricing pictures/a.png", "Pricing%20pictures/a.png"],
					["images/b.jpg", "Pricing pictures/b.jpg", "Pricing%20pictures/b.jpg"],
				],
			)
		})

		it("numbers two pictures that share a name rather than losing one", () => {
			const plans = planPictureCopies(["one/photo.png", "two/photo.png"], "Copy pictures")
			assert.deepEqual(
				plans.map((plan) => plan.to),
				["Copy pictures/photo.png", "Copy pictures/photo 2.png"],
			)
		})

		it("never copies a file from outside the piece's folder", () => {
			const plans = planPictureCopies(["../secret.png", "images/../../up.png", "https://x.com/a.png"], "F")
			assert.deepEqual(plans, [])
		})

		it("only copies pictures, not other files a link might name", () => {
			assert.deepEqual(planPictureCopies(["notes.txt", "script.js"], "F"), [])
		})

		it("reads an address with spaces however it was written", () => {
			const markdown = "![A](my%20photo.png)\n\n![B](<my photo.png>)\n"
			const addresses = pictureAddresses(markdown)
			assert.deepEqual(addresses, ["my%20photo.png"])
			const plans = planPictureCopies(addresses, "Copy pictures")
			assert.equal(plans[0].from, "my photo.png")

			const rewritten = rewritePictureLinks(markdown, plans)
			assert.equal(
				rewritten,
				"![A](Copy%20pictures/my%20photo.png)\n\n![B](Copy%20pictures/my%20photo.png)\n",
			)
		})

		it("rewrites only the address, keeping the description and title", () => {
			const markdown = '![A *lovely* view](view.jpg "Sunset")\n\n[ref]: view.jpg "Again"\n\n![x][ref]\n'
			const plans = planPictureCopies(pictureAddresses(markdown), "F")
			assert.equal(
				rewritePictureLinks(markdown, plans),
				'![A *lovely* view](F/view.jpg "Sunset")\n\n[ref]: F/view.jpg "Again"\n\n![x][ref]\n',
			)
		})

		it("leaves hosted pictures and anything not copied exactly as they were", () => {
			const markdown = "![Hosted](https://example.com/a.png)\n\n![Missing](gone.png)\n"
			assert.equal(rewritePictureLinks(markdown, []), markdown)
		})
	})
})
