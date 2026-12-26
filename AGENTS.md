# Project instructions

## GitHub Pages deployment

- `master` is the source branch; `gh-pages` is the deployed static site: `/` is the app and `/docs/` is the documentation.
- Every update published to `master` must also update the `gh-pages` release. Never leave `gh-pages` behind `master`.
- The local `.git/hooks/pre-push` hook automatically builds the pushed `master` commit and updates GitHub `gh-pages` whenever `git push` targets `origin`. Do not remove or bypass the hook for `master` pushes.
- If pushing through another remote or after a fresh clone without the hook: run `npm run build`, assemble `dist/`, `docs/`, `README.md`, `LICENSE` and `.nojekyll` in `gh-pages`, commit, and push it to GitHub.
