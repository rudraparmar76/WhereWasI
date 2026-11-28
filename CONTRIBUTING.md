# Contributing to WhereWasI

Thank you for your interest in contributing to **WhereWasI**!

## Prerequisites
- **Node.js 24+** and **npm**
- **Google Chrome** or **Chromium** (for loading the unpacked extension or running full Playwright browser tests)

## Local Setup

```sh
git clone https://github.com/rudraparmar76/WhereWasI.git
cd WhereWasI
npm ci
npm run build
```

Load the generated `dist/` folder in `chrome://extensions` with **Developer mode** enabled.

## Testing

```sh
# Fast browser-independent domain & protocol unit tests
npx playwright test tests/domain.spec.ts

# Full Playwright end-to-end extension suite (requires Chromium)
npx playwright install chromium
npm test
```

## Pull Request Guidelines
- Keep changes focused and preserve WhereWasI's **local-first, zero-backend** privacy guarantees.
- Ensure `npm run build` (`tsc && vite build`) passes with zero errors.
- Add or update tests in `tests/` for any new domain rules or user flows.
- Update [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) or [README.md](README.md) when adding new modules or user-facing behavior.

