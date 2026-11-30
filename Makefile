.PHONY: deps check test verify-managed-cli release-checks build test-ui test-host test-host-headless test-all package browser-deps verify-release-tag release-assets github-release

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

test-all: test test-ui test-host package

verify-managed-cli:
	node --import tsx scripts/verify-managed-cli.ts

release-checks: test-all verify-managed-cli

verify-release-tag:
	node -e "const p = require('./package.json'); if ('v' + p.version !== process.env.RELEASE_TAG || p.preview) throw Error('Expected stable tag v' + p.version)"

release-assets: verify-release-tag verify-managed-cli
	$(MAKE) package
	node scripts/verify-package.mjs --checksum

github-release: verify-release-tag
	shasum -a 256 -c SHA256SUMS
	gh release create "$$RELEASE_TAG" "teams-companion-$${RELEASE_TAG#v}.vsix" SHA256SUMS --verify-tag --title "Teams Companion $$RELEASE_TAG" --notes-file .github/release-notes.md
