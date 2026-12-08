import * as assert from "node:assert/strict"
import { openWritingLink, shortcutFile } from "../src/library/shortcut"

describe("the shortcut to my writing", () => {
	const link = openWritingLink("vscode", "ahmed-khalifa.writers-studio")

	it("opens the writing through the running VS Code's own address", () => {
		assert.equal(link, "vscode://ahmed-khalifa.writers-studio/open")
		assert.equal(
			openWritingLink("vscode-insiders", "Ahmed-Khalifa.Writers-Studio"),
			"vscode-insiders://ahmed-khalifa.writers-studio/open",
		)
	})

	it("is a .webloc on a Mac, which can go in the Dock", () => {
		const file = shortcutFile("darwin", link, "My Writing")
		assert.equal(file.fileName, "My Writing.webloc")
		assert.match(file.contents, /<key>URL<\/key>\s*<string>vscode:\/\/ahmed-khalifa\.writers-studio\/open<\/string>/)
		assert.equal(file.executable, false)
	})

	it("is a .url on Windows, with Windows line endings", () => {
		const file = shortcutFile("win32", link, "My Writing")
		assert.equal(file.fileName, "My Writing.url")
		assert.equal(file.contents, `[InternetShortcut]\r\nURL=${link}\r\n`)
	})

	it("is a runnable desktop entry on Linux", () => {
		const file = shortcutFile("linux", link, "My Writing")
		assert.equal(file.fileName, "my-writing.desktop")
		assert.match(file.contents, new RegExp(`^Exec=xdg-open ${link.replace(/[.]/g, "\\.")}$`, "m"))
		assert.equal(file.executable, true)
	})
})
