# HamTerm — هم‌ترم

Persian-first student agent MVP. A calm, transparent workspace for a student's semester: Today, Courses, Tasks, and Assistant.

## MVP status

This first release is a static, browser-based prototype. It stores data locally in the browser. Background execution, cloud sync, real LLM calls, messaging bots, and university LMS integrations are not enabled yet.

## Deploy

The repository includes a GitHub Actions Pages workflow. In GitHub, open **Settings → Pages**, choose **GitHub Actions** as the build and deployment source, then push to `main`. The workflow deploys the site on every push.

## Local preview

Open `index.html` in a modern browser, or serve this directory with any static HTTP server.

## Product guardrails

- Never forge attendance or submit graded work on behalf of a student.
- Never assist during a live exam.
- Join or record a class only with the instructor's explicit permission and transparent assistant identity.
- Instructor messages remain drafts until the user explicitly approves them.

See `MASTER_PROMPT_FA.md`, `docs/PRODUCT.md`, and `docs/RELEASE_CHECKLIST.md` for product and engineering context.
