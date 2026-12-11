# Craftwork Userpics

Source and creator: [Craftwork Userpics](https://userpics.craftwork.design/).
Retrieved December 8, 2026. The source page describes the Userpics pack as
"Free" and "For Commercial use". This attribution records that statement;
it does not assert a broader license or that these assets are public domain.

These are individual PNG avatars downloaded unchanged from the source page's
`https://userpics.craftwork.design/images/` directory:

- 3ddd_01.png
- 3ddd_05.png
- 3ddd_04.png
- no_comments_12.png
- no_comments_13.png
- upstream_01.png
- upstream_09.png
- upstream_10.png
- upstream_11.png
- upstream_12.png
- teamwork_01.png
- cranks.png

`src/Avatar.tsx` serves these files locally using Vite's base URL. No identity
or name is sent to Craftwork at runtime. Pass the same stable `id` across
screens for consistent selection; without an ID, selection uses `name`.
The avatar is decorative: provide a visible name or accessible label on its
parent. Image errors reveal initials. The default size is 36px; use the `size`
prop or override `--avatar-size` in CSS. Import `{ Avatar }` from `src/Avatar`;
the component imports its own stylesheet. The ordered avatar list determines
the mapping, so changing its order or length changes existing selections.
