# Changelog

Everything that changes in Writer's Studio, written down so you know what to
expect after an update.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
version numbers follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Save a copy as…** on the right-click menu, in the page and in the list of
  your writing. It offers a web page, plain text, or Markdown, with the one you
  used last at the top.
- **Plain text** saves just the words, with the title at the top. On Windows the
  file is marked so Notepad shows curly quotes and accented letters correctly.
- **Markdown** saves a clean copy for somewhere else. You choose whether to keep
  the settings at the top. Pictures kept next to the piece are copied into a
  folder beside the saved file and their links updated; pictures on websites
  stay linked, and the message says which pictures could not be copied. The copy
  is offered on your Desktop so it never turns up in your list as a second piece.
- **A "My writing" button** at the bottom left of every window where your
  writing is not open. One click opens it, in a new window if something else is
  open there, so other work is never closed.
- **A shortcut to your writing.** **Put a shortcut to my writing on the
  Desktop** makes one you can double-click, or keep in the Dock (Mac) or Start
  menu (Windows), to open VS Code with your writing ready.
- **Copy as Markdown** on the right-click menu, for pasting into GitHub, Notion,
  or any site with a Markdown mode.

### Fixed

- **Tables and quotations pasted into Google Docs, Word and Pages** keep their
  borders, full width and quotation bar, instead of arriving squeezed and
  borderless. Blog editors such as WordPress and Beehiiv use their own styling,
  as before.
- **Formatting removed by another app.** On a Mac, if a clipboard cleaner such
  as Pure Paste strips the formatting straight after **Copy for pasting into a
  website**, you are told, rather than finding out when the paste comes out as
  plain words.

### Security

- A Markdown copy only brings along pictures that are ordinary files inside the
  piece's own folder. A link that points elsewhere on your computer, directly or
  through a shortcut, keeps its link and nothing is copied.

## [0.1.0]

The first release. Writer's Studio turns VS Code into a quiet place to write,
with nothing to configure and nothing to learn beyond three keyboard shortcuts.

### Added

- **A home for your writing.** On first run Writer's Studio suggests a
  **Writing** folder inside your **Documents**, or lets you pick somewhere in
  iCloud or Dropbox. A welcome piece opens there and explains the rest. A folder
  that already has other things in it is never filled with starter pieces
  without asking.
- **One list of everything you have written.** The sidebar shows your pieces
  newest first, titled by their own heading rather than by a file name.
  Right-click any piece to rename it, duplicate it, or move it to the trash.
  A duplicate is titled as a copy, and a new piece given a name you have
  already used is numbered, so no two pieces in the list look the same.
  The trash is a folder inside your writing, so nothing is ever deleted outright;
  it is listed at the bottom of the sidebar, where right-clicking a piece puts it
  back.
- **A writing look.** One click hides the parts of the window built for
  programmers and switches to a calm page in a serif typeface, in one of two
  themes: **Paper** for daylight and **Night** for late sessions. In your writing
  it also switches off VS Code's AI coding help and its Sign In button; your
  other projects keep them. It is offered in a dialog the first time your
  writing opens, and again until you answer; after a no, it is in the menu at
  the top of My Writing.
- **Focus mode.** Press Cmd+Alt+Z (Ctrl+Alt+Z on Windows and Linux) to move the
  page to the middle of the window, fade every paragraph except the one you are
  writing, and keep the line you are typing on in a comfortable place on screen.
- **Formatting without symbols.** Bold, italic, links, headings, quotations,
  lists, and tables from the **Formatting** button at the bottom of the window or
  the right-click menu, or from Cmd+B, Cmd+I, and Cmd+Alt+M.
- **A word count that counts the way an editor does.** Words, characters, and
  reading time at the bottom of the window. Settings at the top of a file, code
  samples, and the addresses inside links are left out. Select a passage to count
  just that passage.
- **Spelling.** Misspelled words get a wavy underline. Point at one, or
  right-click it, for suggestions, or
  add names and words you use often to your own dictionary. British or American
  spelling, asked once when you set up the writing look and easy to change.
- **Getting your work out.** **Copy for pasting into a website** for WordPress,
  Ghost, Substack, Medium, or a word processor; **Copy as plain text** with no
  stray symbols; and **Save as a web page**, which writes one self-contained file
  you can send to anyone or print.
- **Templates** for a blog post, an essay, and a newsletter, in a Templates
  folder you can add your own to.
- **Saving on its own.** Your work saves a second after you stop typing. There is
  no save button, and closing the window cannot lose a draft.
- **A way back.** **Writing: Restore the normal VS Code look** puts every
  setting Writer's Studio changed back exactly as it was, including any you had
  customised yourself.

### Security

- Writer's Studio has no account, collects nothing, and makes no network
  requests of its own. Your writing never leaves your computer.
- HTML pasted into a piece is shown as text rather than run, so nothing copied
  from the web can run when you preview, copy, or publish.
- VS Code's question about whether you trust your writing folder is left on.
  If you say no, your writing still opens, saves itself, and counts its words,
  but anything that changes a setting waits until you say yes: the writing look,
  adding words to your dictionary, and keeping the typing line in place in focus
  mode. Copying for a website gives you the HTML rather than formatted text, and
  VS Code switches off the helpers that continue lists, tidy tables, and make a
  list of contents.

### Known limitations

- VS Code does not let an extension hide the Command Palette, the menu bar, or
  some icons in the left-hand bar. They stay, quietly, and you never need them.
  On Windows and Linux the menu bar folds into a single button; on a Mac it stays
  in its usual place at the top of the screen, and Writer's Studio leaves it alone.
- Cmd+B is Bold. Showing and hiding the sidebar moved to Cmd+Alt+B.
- On a Mac, formatted copying uses the system clipboard directly. On Windows
  and Linux, where the system will not accept formatted text on the clipboard,
  copying falls back to the HTML itself, and the message tells you which
  happened.
- Pressing Cmd+I on a passage containing two separate italic phrases adds
  emphasis rather than removing it. Press it on one phrase at a time.
- One piece at a time: multi-chapter projects and export to Word or PDF are
  planned for a later release.
