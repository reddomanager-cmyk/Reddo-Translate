# Reddo Translate V6 — Browser Local Engine (beta)

The entire Reddo translator UI lives on Netlify. Worker codes, profiles and usage checks continue using the existing Supabase database. The server returns an authorized language prompt on `/api/prepare`, never receives message text or raw analysis samples, and validates access on each request. The browser sends the text and prompt directly to local Ollama over loopback. Access is rechecked every 30 seconds while signed in. An in-flight translation may finish before revocation is observed. An administrator cannot prevent independent use of Ollama, copied outputs or modified browser clients. Request statistics represent authorized attempts, not necessarily completed translations.

## Deploy
Replace the contents inside the existing `Reddo_Translate_v4_Netlify` repository folder with this ZIP's contents (do not create a nested folder). Keep Netlify base directory, `public` publish and `netlify/functions` settings. Existing Supabase URL, secret and ADMIN_KEY remain. Ollama cloud variables are no longer used by the deployed functions; no new schema required. Use a current Chrome or Edge browser and HTTPS. The CSP permits only loopback port 11434 in addition to the same origin. The installer configures the exact current Netlify and proposed custom domain origins; if those change, update OLLAMA_ORIGINS. No Cloudflare tunnel or public port.

## Worker
Sign in with existing code. Download local engine from the web page, extract, run installer, allow installation, start/restart Ollama as instructed. Click Connect local engine and approve browser permission. Choose dialect/profile and translate. Online authorization is required for each inference. Analysis also runs locally; saved profile preferences sync to Supabase.

## Verification
`npm test` tests existing library logic and new server-side prepare logic with mocked database responses. It does not test Windows installation or real browser loopback permissions. Test those on one worker PC before roll-out.
