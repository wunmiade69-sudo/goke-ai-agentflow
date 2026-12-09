# Production source manifest — 9 December 2026

The following source files were retrieved from the active Supabase project. Versions and deployment fingerprints are metadata reported by Supabase at export time.

| Edge Function | Active version | Supabase source fingerprint (`ezbr_sha256`) | Local file |
|---|---:|---|---|
| `agentflow-agent-chat` | 32 | `e54706fdd5f0c62cbce8ffee52fd46819524acefb03ddf6780086df5f297141f` | `supabase/functions/agentflow-agent-chat/index.ts` |
| `agentflow-channel-gateway` | 8 | `acb3015b54602486389274378c9aa8057bebb5d9057e06b0b2415ce6b1574e2f` | `supabase/functions/agentflow-channel-gateway/index.ts` |
| `flutterwave-billing` | 11 | `75d8fc407540803ff3ca54bd0792a1006499649df8c65bca41b9caf632e45201` | `supabase/functions/flutterwave-billing/index.ts` |
| `flutterwave-webhook` | 8 | `3f5fd114e5444647b87c73a655f8af5f245f2757153d0f7c15e47e4d408d80cf` | `supabase/functions/flutterwave-webhook/index.ts` |

All four functions were `ACTIVE` and had `verify_jwt=false` in the Supabase function list at export time. Do not change those settings without reviewing each function's own authentication and webhook requirements.

## Frontend provenance

- Saved source snapshot: `Goke-AI-AgentFlow-Phase5-Usage-Allowances-and-Spending-Controls.zip`.
- Frontend files: `src/`, `public/`, `index.html`, `package.json`, `vite.config.ts`, `tsconfig*.json`.
- Latest Vercel deployment recorded: `dpl_4fxncy7Qj4NsRCfG8X5w841VpYek`.
- Latest deployment Git commit: `60e9ac6f4e18800b9fbc5a3566480a27732d3cbb` (`Billing contrast patch`).
- Exact latest frontend source could not be fetched because the private repository was not available through the connected GitHub account and the Git-based Vercel deployment did not expose a file tree through the available source-file endpoint.

## Export boundaries

- Supabase function source files are current active production exports.
- Frontend source is the saved Phase 5 archive snapshot; it is not confirmed byte-for-byte current with the later production Git commit.
- Database migration SQL source coverage is partial; see `../supabase/migrations/PRODUCTION-APPLIED-MIGRATIONS.md`.
- No environment secrets or user data are included.
