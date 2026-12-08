#!/bin/bash
# Double-click this in Finder to bring your own copy of Writer's Studio up to
# date: it fetches the latest code from GitHub, builds it, and installs it into
# VS Code. Also runs as `npm run update-local` from the project folder.
set -euo pipefail

cd "$(dirname "$0")/.."

say_step() { printf '\n\033[1m%s\033[0m\n' "$1"; }
fail() { printf '\n\033[31m%s\033[0m\n' "$1"; exit 1; }

say_step "1 of 4: Getting the latest version from GitHub"
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
	fail "This copy has changes that are not on GitHub, so it was left alone. Run 'git status' to see them."
fi
git pull --ff-only || fail "Could not get the latest version. Check your internet connection and try again."

say_step "2 of 4: Installing what it needs"
npm ci --no-audit --no-fund || fail "Installing failed. Try again, and if it fails twice, send the message above to Claude."

say_step "3 of 4: Building"
npm run package || fail "Building failed. Send the message above to Claude."

say_step "4 of 4: Installing into VS Code"
CODE="code"
if ! command -v code >/dev/null 2>&1; then
	CODE="/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code"
	[ -x "$CODE" ] || fail "Could not find VS Code. Is it in your Applications folder?"
fi
VERSION="$(node -p "require('./package.json').version")"
"$CODE" --install-extension "writers-studio-${VERSION}.vsix" --force || fail "Installing into VS Code failed."

printf '\n\033[32mDone. In VS Code, press Cmd+Shift+P and choose "Developer: Reload Window" (or quit and reopen it).\033[0m\n\n'
