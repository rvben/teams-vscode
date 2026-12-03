.PHONY: deps check test dependency-check verify-managed-cli release-checks build test-ui test-host test-host-headless test-all package browser-deps verify-release-tag release-assets github-release

deps:
	npm ci

check:
	npm run check

test:
	npm test

build:
	npm run build

browser-deps:
	npx --no-install playwright install --with-deps chromium

test-ui: build
	npm run test:ui

test-host: build
	npm run test:host

test-host-headless: build
	xvfb-run -a npm run test:host

package:
	npm run package

dependency-check: deps check test package
	git diff --exit-code -- THIRD_PARTY_NOTICES.md

test-all: test test-ui test-host package

verify-managed-cli:
	npm run verify:managed-cli

release-checks: test-all

verify-release-tag:
	node -e "const p = require('./package.json'); if ('v' + p.version !== process.env.RELEASE_TAG || p.preview !== true) throw Error('Expected preview tag v' + p.version)"

release-assets: verify-release-tag
	$(MAKE) package
	node scripts/verify-package.mjs --checksum

github-release: verify-release-tag
	shasum -a 256 -c SHA256SUMS
	gh release create "$$RELEASE_TAG" "teams-companion-$${RELEASE_TAG#v}.vsix" SHA256SUMS --verify-tag --prerelease --latest=false --title "Teams Companion $$RELEASE_TAG (Preview)" --notes-file .github/release-notes.md
