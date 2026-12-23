# Portfolio island

## Change things
- All text, links and game entries: `index.html` (the island panels copy from it)
- The island itself: `js/world.js`
- Controls and camera: `js/main.js`
- New resume: replace `assets/Mohd-Rizwan-resume.pdf`

## Publish on GitHub Pages
1. Push this folder to a GitHub repository. `index.html` must be at the top level.
2. In the repository: Settings > Pages > Deploy from a branch > `main`, folder `/ (root)`.

There is no build step. `.gitignore` keeps the root copy of the resume out of the repository;
the site uses `assets/Mohd-Rizwan-resume.pdf`.

## Playing games inside the site
itch.io blocks hotlinking, so game buttons open itch. To play one inside the portfolio, put its
Unity WebGL build in `games/<name>/`, add this inside that game's `<article>` in `index.html`,
and upload `games/` too:

    <button class="btn primary" data-embed="games/<name>/index.html">play it here</button>

In Unity, turn compression off (Player Settings > Publishing) unless your host is set up to
serve compressed builds.

## Link previews
After hosting, change `og:image` in `index.html` to the full address of `assets/preview.jpg`.
