# Book Editor

A local-first book compiler. Plain-text manuscripts in, typeset DOCX and PDF
out. It runs on your machine: no account, no cloud, no AI in the text.

## Run

```sh
python3 -m venv .venv
.venv/bin/pip install -e engine
npm --prefix web install
npm --prefix web run dev
```

Open <http://127.0.0.1:4311>.

PDF output needs LibreOffice (`soffice`). The fonts named in a book's
`book.yaml` must be installed on the machine; the build never downloads one.

## Check

```sh
.venv/bin/python -m unittest discover -s engine/tests
npm --prefix web run build
```

The full specification lives in [docs/spec.md](docs/spec.md).
