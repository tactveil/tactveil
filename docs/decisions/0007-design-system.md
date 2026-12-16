# 0007: Visual system

**Research.** Current developer-infrastructure sites (Stripe, Linear, Vercel, Clerk, Cloudflare) converge on dark surfaces, a grotesque type family and monospace code, and many fall back on gradient washes and identical card grids. General 2026 trend surveys emphasize dark themes for developer tools, distinctive type, performance-led minimalism and accessibility.
**Decision.**
- Palette from the brief: obsidian #080A0F, surface #11151D, lavender #A7B2FF, silver #C9CED8, off-white #ECEEF2, slate #8A93A6. Green #8FE3B5 and red #FF9A9A are reserved for real verification results.
- Type: Instrument Sans for everything (precise, slightly condensed grotesque, not the usual Inter/Geist); JetBrains Mono only for code, keys and hashes. Scale 1.25.
- Signature element: a ridge mark computed from a SHA-256 digest, never from biometrics. The hero redraws it from the visitor's live authorization digest. This is the single orchestrated animation; reduced motion is respected.
- Structure: no card grids. Content is tables and ledgers that carry information. The home page's core is a "proves / does not prove" table.
- Built with Tailwind v4 tokens and hand-written components (no UI kit) to keep the bundle small and the look specific.
**Checks.** axe-core WCAG 2.2 AA: 0 violations on 9 pages; no horizontal overflow at 375 px.
