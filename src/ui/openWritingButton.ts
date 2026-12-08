import * as vscode from "vscode"
import { strings } from "./strings"

/**
 * A "My writing" button at the bottom left, shown whenever the writing is not
 * the folder open in this window.
 *
 * VS Code reopens whatever was open last, which is often not the writing, and
 * the way back (a pen icon, or a command whose name the writer has to recall)
 * was easy to forget. This puts the way back in plain words on every window,
 * and disappears once the writing is open, so it never sits on top of the
 * writing itself.
 */
export class OpenWritingButton {
	private readonly item: vscode.StatusBarItem

	constructor() {
		this.item = vscode.window.createStatusBarItem("writersStudio.openWriting", vscode.StatusBarAlignment.Left, 1000)
		this.item.name = strings.openWriting.buttonName
	}

	/**
	 * @param libraryOpen the writing is the folder open in this window.
	 * @param librarySet the writer has chosen where their writing lives.
	 */
	update(libraryOpen: boolean, librarySet: boolean): void {
		if (libraryOpen) {
			this.item.hide()
			return
		}
		if (librarySet) {
			this.item.text = `$(book) ${strings.openWriting.buttonText}`
			this.item.tooltip = strings.openWriting.buttonTooltip
			this.item.command = "writersStudio.openLibrary"
		} else {
			this.item.text = `$(book) ${strings.openWriting.setUpText}`
			this.item.tooltip = strings.openWriting.setUpTooltip
			this.item.command = "writersStudio.runSetup"
		}
		this.item.show()
	}

	dispose(): void {
		this.item.dispose()
	}
}
