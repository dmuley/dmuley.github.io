# Dhruv Muley's website

This site is built with [Jekyll](https://jekyllrb.com/) and published as static pages by GitHub Pages.

## Editing content

- `index.md` contains the home page and biography.
- `research.md`, `teaching.md`, and `cv.md` contain the other pages. Add a research publication by copying an existing entry and editing its text and links.
- `_data/navigation.yml` lists the links in the shared navigation.
- `_layouts/default.html` contains the shared page structure; `assets/css/site.css` controls the appearance.
- Images are in `images/`, teaching PDFs in `C10/`, and CV PDFs in `cvs/`. To update the CV, add the new PDF and change its link in `cv.md`.

The lines between `---` at the top of each page specify its layout, title, description, and address. To add a page, create a Markdown file with similar front matter, give it a unique `permalink`, and add it to `_data/navigation.yml` if it belongs in the navigation. For links to local assets, use Jekyll's `relative_url` filter, as in the existing pages.

## Writing equations

Use double dollar signs for LaTeX math in Markdown. Keep an inline expression on the same line as the surrounding text:

```markdown
The sound speed is $$c_s$$.
```

For a centered equation, put the delimiters on separate lines:

```markdown
$$
E = mc^2
$$
```

Research descriptions use `<details markdown="1">`, so the same syntax works inside them. MathJax loads from jsDelivr in the visitor's browser; an internet connection and JavaScript are needed to render equations.

## Previewing and publishing

Install Ruby and the [GitHub Pages gem](https://github.com/github/pages-gem), then run:

```sh
gem install github-pages
jekyll serve
```

Open the local address printed by Jekyll. GitHub Pages is currently configured to build the root of the `master` branch; changes are published when they reach that branch. The generated `_site/` folder is a local build output and should not be committed.

Older links to `/#intro`, `/#research`, `/#teaching`, and `/#cv` continue to work. Without JavaScript, the latter three lead to their respective links in the main navigation.
