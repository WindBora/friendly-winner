# LocalOTP

A GitHub Pages-ready TOTP generator that runs entirely in the browser. Add a
single Base32 secret or import many secrets from CSV, then copy live
verification codes as their circular timers count down.

## Privacy model

- Secrets are held in memory only and disappear on refresh or tab close.
- TOTP calculation uses the browser's built-in Web Crypto API.
- The production page blocks network connections after its own files load.
- There are no analytics, remote fonts, API routes, or server-side storage.

Because this is a browser app, only use a deployment you trust. Anyone who can
change the hosted JavaScript could access secrets entered into a future version.
For the strongest control, audit the code and serve the static out directory
yourself.

## Supported input

- Plain Base32 secrets (spaces, hyphens, lowercase, and padding are accepted).
- otpauth://totp/... URLs with SHA1, SHA256, or SHA512 settings.
- CSV upload or pasted CSV:
  - one secret per row;
  - name,secret rows without a header; or
  - headers such as name,secret, account,key, or issuer,otpauth_url.

Comma, semicolon, tab, quoted values, and UTF-8 BOMs are supported.

## Local development

    pnpm install
    pnpm dev

Run the correctness tests and production build:

    pnpm test
    pnpm build

The static site is written to out/.

## Deploy to GitHub Pages

1. Push the repository to GitHub with main as the default branch.
2. In **Settings → Pages → Build and deployment**, choose **GitHub Actions**.
3. Push to main or run the **Deploy to GitHub Pages** workflow manually.

The build infers the repository subpath automatically. For a custom domain that
serves from /, add a repository Actions variable named PAGES_BASE_PATH with the
value /. You can also set NEXT_PUBLIC_SITE_URL to the full custom-domain URL so
social previews use that address.
