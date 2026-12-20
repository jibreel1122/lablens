# LabLens

LabLens extracts structured results from lab-report images and PDFs, presents values for review, and displays trends. It supports optional AI assistance alongside deterministic parsing and validation.

## Architecture

Next.js and React implement the document workflow. PDF.js and Tesseract support extraction and OCR. SQLite stores local records. Parsers, validators, and optional AI adapters are in `lib/`.

## Local development

Use Node.js 20 or newer and the build prerequisites for `better-sqlite3`. Run `npm ci`, copy `.env.example` to `.env.local`, and set a fresh `LL_AUTH_SECRET`. Leave AI credentials unset for deterministic extraction. Run `npm run dev` and visit `/demo`. Check the project with `npm run typecheck` and `npm test`.

## Release contents

Real reports, production settings, and accounts are excluded. The sample report uses synthetic data.

![Synthetic lab report provided by the demo](public/sample-report-en.png)
