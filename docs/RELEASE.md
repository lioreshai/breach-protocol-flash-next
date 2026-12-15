# Releases

The product lead owns releases and their changelog; a feature PR describes its change in its own body and adds
no `Unreleased` entry. The interval and the handoff grace live in `release-policy.json`, measured from the last
successfully published stable GitHub release — a failed attempt, a tag without a release, or a product review
does not reset that clock, and no merged changes means no empty release. The `release` check enforces the debt on
feature PRs; a scheduled check records an overdue release in the release-due issue, and an API error fails rather
than reporting no debt.

1. Review what merged since the last published version; write concise player-facing Added / Changed / Fixed
   notes, linking PRs and stating unfinished work. Take the next patch version.
2. Open a `release/vX.Y.Z` PR with the new `CHANGELOG.md` section and `release.json`, whose metadata pins the
   merged source commit and the previous version. Release PRs package merged work; earlier sections are kept.
3. Review the notes against the actual changes, verify required CI, integrate the exact reviewed head with the
   authorized identity and a normal fast-forward push. Never bypass protection.
4. On that merge commit, with green checks, cut an annotated tag and publish a GitHub release whose notes match
   the changelog. Later commits belong to the next release; a tag alone is not a release — verify publication.
5. Verify the deployed game and record any concrete blocker. Never postpone the due date silently.

Nothing here cuts the tag, so steps 4-5 can sit unfinished with no failure anywhere. `release publish (main)` in
`release-publish.yml` asks, on every push to `main` and hourly, whether a published release and its tag carry the
version `release.json` names, and goes red once that state is older than the grace — that row, not the `release`
row on someone else's PR, is where the debt sits mid-handoff. On the merged release commit itself, before its tag
can exist, `ci.yml` prints a named `KNOWN` row and passes (#792); a tag that *does* exist is read as a Git object
whoever asks, so a lightweight, mis-pointed, mis-pinned or foreign-stamped one still fails.
