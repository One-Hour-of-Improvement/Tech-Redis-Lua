# Redis & Lua Atomic Scripting

A concise, visual-first 1-hour learning pack on why **Redis embeds a Lua VM** inside its single-threaded event loop, how `EVALSHA` eliminates distributed race conditions in 1 RTT, and the 3 production Lua scripts every backend engineer should master.

## Interactive Labs (Open Directly in Browser — 100% Offline)
- **`index.html`** — Curriculum Hub & 1-hour roadmap.
- **`lua-in-redis-guide.html` (Lab 1)** — Embedded Lua VM architecture diagram, `EVAL` vs. `EVALSHA` vs. Redis Functions, safe vs. dangerous patterns, and `go-redis/v9` integration.
- **`lua-production-patterns.html` (Lab 2)** — Interactive Naive vs. Atomic Lua oversell simulator + 3 battle-tested scripts: **Flash-Sale Stock `DECR`**, **Safe Distributed Lock Release**, and **Centralized GCRA Rate Limiter**.
