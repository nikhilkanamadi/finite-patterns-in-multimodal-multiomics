# GitHub Pages Setup (docs/)

This documentation site is ready to publish from the `docs/` folder.

## Enable Pages

1. Go to **Repository Settings -> Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Set branch to your default branch (for example `main`) and folder to **`/docs`**.
4. Save.

GitHub Pages will build a Jekyll site using `docs/_config.yml`.

## Entry point

- Home page: `docs/index.md`
- Representation docs: `docs/representation-mapping/*.md`

## Local preview (optional)

If you want to preview locally with Jekyll:

```bash
cd docs
bundle exec jekyll serve
```
