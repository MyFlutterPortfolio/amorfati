# AMOR FATI Studio site

The public GitHub Pages site is a static Uzbek landing page for the Android game. Android source code is stored separately in the private MyFlutterPortfolio/amorfati-game repository.

## Edit and publish

- Update index.html and styles.css for page content and design.
- Edit src/app.js, then rebuild app.js with npx --yes esbuild@0.25.12 src/app.js --minify --target=es2022 --outfile=app.js.
- Push main to publish through .github/workflows/pages.yml.

## Media

- assets/gameplay.mp4 is a short, silent gameplay excerpt. Its matching poster is assets/gameplay-poster.jpg.
- assets/moment-*.jpg are stills used in the three play steps.
- assets/og-cover.jpg is the social preview image.

Release details load from the public GitHub Releases API and are cached locally for 15 minutes. The page has a direct v1.1.0 fallback URL, a locally generated QR code, Android WebView help, and iOS share behavior. It has no cookie banner or bundled analytics.
