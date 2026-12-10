# Glint

Live desktop widgets for macOS: a gallery of widgets, drag-to-arrange layout, and skins built from plain HTML and CSS.

## Run from source

```
npm ci
npm start
```

## Build and test

Every push runs `.github/workflows/mac-test.yml` on a macOS runner. It packages the app, signs it ad hoc, builds compressed disk images, installs from the image, launches Glint and saves screenshots and logs. Results are uploaded as workflow artifacts and committed to the `mac-test-results-*` branches.
