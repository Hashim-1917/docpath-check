# Docpath Check

Catch broken Markdown paths before pushing. If your link says `guide.md` and Git tracks `Guide.md`, a Windows preview may open it. Docpath reports the exact spelling Git expects.

Run with Git and Node.js 22 or newer. No packages, network requests or file edits.

```sh
node check.mjs
node check.mjs --json
node --test
```

To check another project, run `node /path/to/check.mjs` from anywhere inside its Git working tree. Stage the changes you want checked first. Both file names and document contents come from the **Git index**, so unstaged edits and untracked files are invisible. In a clean CI checkout this checks the checked-out commit.

```text
docs/index.md:7:9 case-mismatch "guide.md#setup" → "Guide.md#setup"
2 Markdown files checked, 1 issue
```

Exit codes are 0 for clean, 1 for findings and 2 for a Git or usage error. JSON includes a checked count and an issues array with file, line, column, reason, target and an optional suggestion. Positions start at one.

## Coverage

Checks single-line inline links, images and reference definitions in .md and .markdown files. Leading slashes start at the repository root. Directory links are allowed. Query strings and fragments are preserved in suggestions but ignored during lookup. It reports missing files, capitalization differences, invalid percent escapes and paths outside the repo.

This is a lightweight scanner. It skips common fenced and inline code examples, external URLs and fragment-only links. It does not validate headings, HTML, generated site routes, symlink targets or submodule contents. Complex Markdown, comments, indented code and multiline syntax can produce missed links or false positives. Each document requires a Git subprocess. The index listing and each document must individually fit in 64 MiB.

## Continuous integration

Copy check.mjs and the [workflow](.github/workflows/check.yml) into your project. Remove the test step if you omit check.test.mjs.

## Contributing

Include a minimal failing Markdown sample and the expected result in [the tests](check.test.mjs). Run both the tests and the checker before submitting. Useful next improvements include recognizing HTML comments and batching blob reads for large repositories. Keep the checker offline and read-only.

Created with AI assistance. [MIT license](LICENSE).
