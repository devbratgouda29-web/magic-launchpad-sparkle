<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- War Council actions use the authenticated client as the source of truth, with local state as a render cache; invite acceptance and join approvals create membership only after the corresponding pending action is validated.
- Profile display reads use a restricted projection, tag searches use exact-match database functions, and shared private previews use authenticated, note-path-checked signed links so unrelated data stays protected.
