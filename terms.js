(function () {
  'use strict';

  var TERMS = {
    GCRA: {
      full: 'Generic Cell Rate Algorithm',
      short: 'Leaky-bucket equivalent that stores only 1 float timestamp (TAT) instead of water level + last timestamp.',
      analogy: 'A single-track railway timetable: instead of counting trains in the station, you only record the exact time the track will next be free.',
      detail: 'GCRA tracks the Theoretical Arrival Time (TAT)—the moment the bucket will be empty. Every allowed request pushes TAT forward by T = period / limit. If (eff_tat - now) exceeds burst tolerance τ, the request is denied. Mathematically identical to Leaky Bucket, with half the Redis state.',
      svg: '<svg viewBox="0 0 320 92" font-family="Inter,sans-serif"><rect x="10" y="34" width="300" height="24" rx="5" fill="#e2e8f0"/><rect x="40" y="34" width="150" height="24" rx="4" fill="#bbf7d0" stroke="#10b981"/><line x1="40" y1="24" x2="40" y2="66" stroke="#0f172a" stroke-width="2.5"/><text x="40" y="18" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">now</text><line x1="150" y1="24" x2="150" y2="66" stroke="#7c3aed" stroke-width="2.5"/><text x="150" y="80" text-anchor="middle" font-size="10" font-weight="700" fill="#7c3aed">TAT (+T per allow)</text><text x="115" y="50" text-anchor="middle" font-size="10" font-weight="700" fill="#047857">admissible (≤ τ)</text></svg>'
    },
    TAT: {
      full: 'Theoretical Arrival Time',
      short: 'The single float timestamp stored in Redis: the future time when the rate-limiter bucket will be completely empty.',
      analogy: 'The "next available appointment" timestamp on a barber\'s clock. Each haircut pushes it forward by 20 minutes; if it\'s more than 1 hour ahead of now, the shop is full.',
      detail: 'On each request at time now: eff_tat = max(TAT, now). The gap (eff_tat - now) is the current backlog in seconds—which equals (Leaky Bucket water × T). If allowed, TAT becomes eff_tat + T.',
      svg: '<svg viewBox="0 0 320 84" font-family="Inter,sans-serif"><rect x="16" y="22" width="115" height="36" rx="6" fill="#eff6ff" stroke="#3b82f6"/><text x="73" y="44" text-anchor="middle" font-size="11" font-weight="700" fill="#1e3a8a">key: rl:airasia</text><path d="M135 40 H175" stroke="#475569" stroke-width="2"/><polygon points="175,36 183,40 175,44" fill="#475569"/><rect x="186" y="22" width="118" height="36" rx="6" fill="#f5f3ff" stroke="#7c3aed"/><text x="245" y="44" text-anchor="middle" font-size="11" font-weight="700" fill="#5b21b6">TAT = 17335.42</text><text x="160" y="75" text-anchor="middle" font-size="10" fill="#64748b">1 key, 1 float — auto-expires when now ≥ TAT</text></svg>'
    },
    Redis: {
      full: 'Remote Dictionary Server (In-Memory Key-Value Store)',
      short: 'Centralized in-memory store acting as both shared quota state and single shared clock across all pods.',
      analogy: 'One master whiteboard + wall clock in the lobby. All 50 workers look at the same board and the same clock instead of their own watches.',
      detail: 'Because Redis runs commands on a single main event-loop thread, atomic operations and Lua scripts execute serially without race conditions, at ~0.5–2ms latency inside the same VPC/AZ.',
      svg: '<svg viewBox="0 0 320 90" font-family="Inter,sans-serif"><rect x="14" y="14" width="66" height="22" rx="4" fill="#e0f2fe" stroke="#0284c7"/><text x="47" y="29" text-anchor="middle" font-size="10" font-weight="700" fill="#0369a1">Pod 1</text><rect x="14" y="54" width="66" height="22" rx="4" fill="#e0f2fe" stroke="#0284c7"/><text x="47" y="69" text-anchor="middle" font-size="10" font-weight="700" fill="#0369a1">Pod 50</text><path d="M80 25 L132 42 M80 65 L132 48" stroke="#475569" stroke-width="1.8"/><rect x="134" y="22" width="170" height="46" rx="7" fill="#fef2f2" stroke="#dc2626"/><text x="219" y="43" text-anchor="middle" font-size="11.5" font-weight="700" fill="#991b1b">Redis (1 Main Thread)</text><text x="219" y="58" text-anchor="middle" font-size="9.5" fill="#7f1d1d">Shared Key + Shared TIME</text></svg>'
    },
    Lua: {
      full: 'Embedded Redis Lua Scripting (EVAL / EVALSHA)',
      short: 'Executes read-check-write rate-limit logic atomically inside Redis in 1 network round-trip with zero race conditions.',
      analogy: 'Handing a bank teller one sealed instruction slip ("check balance; if enough, withdraw $50") instead of stepping out of line between checking and withdrawing.',
      detail: 'Redis runs an entire Lua script from start to finish on its single thread before processing any command from another pod. This eliminates Check-Then-Act races, removes lock deadlocks, and cuts 5 round-trips down to 1.',
      svg: '<svg viewBox="0 0 320 88" font-family="Inter,sans-serif"><rect x="12" y="22" width="84" height="42" rx="6" fill="#eff6ff" stroke="#2563eb"/><text x="54" y="47" text-anchor="middle" font-size="10.5" font-weight="700" fill="#1e3a8a">Go Pod</text><path d="M96 36 H148" stroke="#047857" stroke-width="2"/><polygon points="148,32 156,36 148,40" fill="#047857"/><text x="124" y="29" text-anchor="middle" font-size="9" font-weight="700" fill="#047857">1 RTT</text><rect x="158" y="14" width="150" height="58" rx="7" fill="#ecfdf5" stroke="#059669"/><text x="233" y="34" text-anchor="middle" font-size="10.5" font-weight="700" fill="#065f46">Atomic Lua Script</text><text x="233" y="50" text-anchor="middle" font-size="9.5" fill="#047857">TIME → GET → Check → SET</text><text x="233" y="64" text-anchor="middle" font-size="9" fill="#065f46">(No pod can interleave!)</text></svg>'
    },
    EVALSHA: {
      full: 'Redis EVALSHA (Execute Cached Lua Script by SHA-1)',
      short: 'Runs a pre-cached Lua script in Redis by sending only its 40-char SHA-1 hash instead of the full script body.',
      analogy: 'Ordering "Combo #2" at a fast-food counter instead of reciting every ingredient every single time.',
      detail: 'Libraries like go-redis/redis_rate automatically preload the GCRA Lua script once and invoke it via EVALSHA, saving network bandwidth on every rate-limit check.',
      svg: '<svg viewBox="0 0 320 80" font-family="Inter,sans-serif"><rect x="16" y="20" width="130" height="36" rx="6" fill="#f1f5f9" stroke="#64748b"/><text x="81" y="42" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">EVALSHA 8f2a... 1 key</text><path d="M146 38 H186" stroke="#0284c7" stroke-width="2"/><polygon points="186,34 194,38 186,42" fill="#0284c7"/><rect x="196" y="20" width="108" height="36" rx="6" fill="#ecfdf5" stroke="#059669"/><text x="250" y="42" text-anchor="middle" font-size="10.5" font-weight="700" fill="#065f46">Cached Script</text></svg>'
    },
    TTL: {
      full: 'Time To Live (Key Expiration)',
      short: 'Auto-expiry attached to a Redis key so idle rate-limiter keys clean themselves up automatically.',
      analogy: 'A parking meter receipt: once the time expires, the slot is cleared automatically without anyone sweeping it.',
      detail: 'In GCRA, once now ≥ TAT the bucket is empty. Setting Redis EX = ceil(TAT - now) guarantees idle keys disappear automatically, keeping Redis RAM bounded.',
      svg: '<svg viewBox="0 0 320 80" font-family="Inter,sans-serif"><rect x="26" y="18" width="268" height="24" rx="5" fill="#f1f5f9" stroke="#94a3b8"/><text x="160" y="34" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">SET rl:airasia 10.00 EX 10</text><rect x="26" y="52" width="268" height="10" rx="5" fill="#e2e8f0"/><rect x="26" y="52" width="150" height="10" rx="5" fill="#0284c7"/><text x="160" y="75" text-anchor="middle" font-size="9.5" fill="#64748b">Auto-deleted after 10s of inactivity</text></svg>'
    },
    SETNX: {
      full: 'SET if Not eXists (Redis SET key val NX PX ttl)',
      short: 'Atomic Redis command that writes a key ONLY if it does not already exist—used to acquire distributed locks.',
      analogy: 'Claiming a study room by writing your name on the whiteboard only if the slot is blank.',
      detail: 'When two pods race to acquire a lock with SET lock:airasia podA NX PX 1000, Redis guarantees exactly one pod gets OK and the other gets nil. Always include a PX/EX expiry so a crashed pod never holds the lock forever.',
      svg: '<svg viewBox="0 0 320 86" font-family="Inter,sans-serif"><rect x="14" y="14" width="90" height="24" rx="5" fill="#ecfdf5" stroke="#059669"/><text x="59" y="30" text-anchor="middle" font-size="10" font-weight="700" fill="#065f46">Pod A → OK ✓</text><rect x="14" y="48" width="90" height="24" rx="5" fill="#fef2f2" stroke="#dc2626"/><text x="59" y="64" text-anchor="middle" font-size="10" font-weight="700" fill="#991b1b">Pod B → nil ✗</text><path d="M104 26 L154 42 M104 60 L154 46" stroke="#475569" stroke-width="1.6"/><rect x="156" y="22" width="150" height="42" rx="6" fill="#fffbeb" stroke="#d97706"/><text x="231" y="41" text-anchor="middle" font-size="10.5" font-weight="700" fill="#92400e">lock:airasia (NX PX)</text><text x="231" y="56" text-anchor="middle" font-size="9.5" fill="#78350f">Only 1 winner allowed</text></svg>'
    },
    'Race Condition': {
      full: 'Check-Then-Act / Read-Modify-Write Race Condition',
      short: 'Bug where two pods read the same stale counter simultaneously and both allow a request, breaching the quota.',
      analogy: 'Two roommates checking the fridge at the same time, seeing 1 egg left, and both promising guests an omelette.',
      detail: 'If Pod A and Pod B run separate GET then SET commands against Redis, both can read TAT=8.0 (1 slot left), both decide ALLOW, and both call AirAsia—exceeding the vendor quota and clobbering each other\'s write.',
      svg: '<svg viewBox="0 0 320 90" font-family="Inter,sans-serif"><text x="20" y="20" font-size="10" font-weight="700" fill="#0369a1">Pod A: GET(8) ──────► SET(10) ✓</text><text x="20" y="44" font-size="10" font-weight="700" fill="#b91c1c">Pod B:    GET(8) ──────► SET(10) ✗ OVERFLOW!</text><rect x="20" y="58" width="280" height="22" rx="4" fill="#fef2f2" stroke="#fca5a5"/><text x="160" y="73" text-anchor="middle" font-size="10" font-weight="700" fill="#991b1b">Both saw 1 slot left → 2 calls sent!</text></svg>'
    },
    'Hash Tag': {
      full: 'Redis Cluster Hash Tag ({tag})',
      short: 'Braces like {airasia}:rl force related keys onto the exact same Redis Cluster shard so Lua scripts work.',
      analogy: 'Putting all folders for "AirAsia" inside the same filing cabinet drawer so one clerk can grab them in a single reach.',
      detail: 'In Redis Cluster (16,384 hash slots), a Lua script fails with CROSSSLOT if its keys live on different shards. Wrapping the shared prefix in {braces} hashes only the braced substring, co-locating all keys on one shard.',
      svg: '<svg viewBox="0 0 320 82" font-family="Inter,sans-serif"><rect x="16" y="20" width="136" height="40" rx="6" fill="#eff6ff" stroke="#3b82f6"/><text x="84" y="38" text-anchor="middle" font-size="10" font-weight="700" fill="#1e3a8a">{airasia}:rl</text><text x="84" y="52" text-anchor="middle" font-size="9" fill="#475569">hashes only "airasia"</text><path d="M152 40 H192" stroke="#475569" stroke-width="2"/><polygon points="192,36 200,40 192,44" fill="#475569"/><rect x="202" y="20" width="102" height="40" rx="6" fill="#ecfdf5" stroke="#059669"/><text x="253" y="44" text-anchor="middle" font-size="10.5" font-weight="700" fill="#065f46">Shard #2</text></svg>'
    },
    'Token Leasing': {
      full: 'Hierarchical Batch Token Leasing',
      short: 'Pods lease a small batch of tokens (e.g., 10) from Redis in 1 Lua call and spend them locally in RAM to cut Redis QPS 10×.',
      analogy: 'A cashier taking a roll of 20 quarters from the vault once an hour instead of walking to the vault for every single customer.',
      detail: 'When a single global rate-limit key exceeds ~100K RPS, hitting Redis on every request becomes a bottleneck. Each pod leases N tokens at once via Lua and serves N−1 requests from local RAM at 0ms.',
      svg: '<svg viewBox="0 0 320 88" font-family="Inter,sans-serif"><rect x="16" y="22" width="100" height="44" rx="6" fill="#fef2f2" stroke="#dc2626"/><text x="66" y="48" text-anchor="middle" font-size="10.5" font-weight="700" fill="#991b1b">Redis Vault</text><path d="M116 44 H172" stroke="#0284c7" stroke-width="2"/><polygon points="172,40 180,44 172,48" fill="#0284c7"/><text x="148" y="36" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0284c7">Lease ×10</text><rect x="182" y="22" width="122" height="44" rx="6" fill="#eff6ff" stroke="#2563eb"/><text x="243" y="41" text-anchor="middle" font-size="10.5" font-weight="700" fill="#1e3a8a">Pod Local RAM</text><text x="243" y="56" text-anchor="middle" font-size="9" fill="#475569">Spends 10 locally (0ms)</text></svg>'
    },
    'Fail-Open': {
      full: 'Fail-Open with Local Fallback Limiter',
      short: 'If Redis times out (>50ms), fall back to a conservative per-pod local limiter instead of failing all flight searches.',
      analogy: 'If the central traffic-control radio goes silent, each intersection switches to a cautious blinking yellow light instead of locking all roads.',
      detail: 'Never let a Redis hiccup take down flight search (fail-closed) OR slam an airline unlimited (blind fail-open). Fall back to local_RPS = global_RPS / expected_pods until Redis recovers.',
      svg: '<svg viewBox="0 0 320 82" font-family="Inter,sans-serif"><rect x="14" y="24" width="90" height="34" rx="5" fill="#fef2f2" stroke="#dc2626"/><text x="59" y="45" text-anchor="middle" font-size="10" font-weight="700" fill="#991b1b">Redis Down</text><path d="M104 41 H148" stroke="#d97706" stroke-width="2" stroke-dasharray="4 3"/><polygon points="148,37 156,41 148,45" fill="#d97706"/><rect x="158" y="18" width="148" height="46" rx="6" fill="#fffbeb" stroke="#d97706"/><text x="232" y="38" text-anchor="middle" font-size="10" font-weight="700" fill="#92400e">Local Fallback Limiter</text><text x="232" y="54" text-anchor="middle" font-size="9.5" fill="#78350f">global_RPS ÷ pod_count</text></svg>'
    },
    '429': {
      full: 'HTTP 429 Too Many Requests',
      short: 'Status code returned by an airline/external API when your fleet exceeds its allowed request quota.',
      analogy: 'A club bouncer saying "we\'re at capacity—come back in 5 seconds."',
      detail: 'Repeated 429s from external airlines or GDS providers can trigger temporary IP bans or Look-to-Book surcharges. Centralized egress rate limiting prevents 429s before calls ever leave your cluster.',
      svg: '<svg viewBox="0 0 320 76" font-family="Inter,sans-serif"><rect x="30" y="18" width="260" height="40" rx="6" fill="#fef2f2" stroke="#dc2626"/><text x="160" y="42" text-anchor="middle" font-size="12" font-weight="800" fill="#991b1b">HTTP/1.1 429 Too Many Requests</text></svg>'
    },
    'RTT': {
      full: 'Round-Trip Time (Network Latency)',
      short: 'Time for a request to travel from a Go pod to Redis and return (~0.5–2ms inside the same VPC/AZ).',
      analogy: 'Walking to the next room to ask a question and walking back. Making 1 trip (Lua) beats making 5 trips (Lock).',
      detail: 'Minimizing Redis round-trips is critical at high QPS. A Redis lock takes 5 RTTs (~5–10ms), whereas a single Lua EVALSHA takes 1 RTT (~1ms).',
      svg: '<svg viewBox="0 0 320 76" font-family="Inter,sans-serif"><rect x="18" y="20" width="74" height="34" rx="5" fill="#eff6ff" stroke="#2563eb"/><text x="55" y="41" text-anchor="middle" font-size="10.5" font-weight="700" fill="#1e3a8a">Go Pod</text><path d="M94 31 H222" stroke="#0284c7" stroke-width="2"/><path d="M222 43 H94" stroke="#047857" stroke-width="2"/><text x="158" y="25" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0284c7">1 RTT ≈ 1ms</text><rect x="226" y="20" width="76" height="34" rx="5" fill="#fef2f2" stroke="#dc2626"/><text x="264" y="41" text-anchor="middle" font-size="10.5" font-weight="700" fill="#991b1b">Redis</text></svg>'
    },
    'Clock Skew': {
      full: 'Host Clock Drift / Skew Across Pods',
      short: 'Small time differences between Kubernetes nodes that cause inconsistent rate limits if pods use local system clocks.',
      analogy: 'Two referees using watches that are 3 seconds apart—one blows the whistle while the other lets the play continue.',
      detail: 'Never pass pod local time into Redis for rate limiting. Always read redis.call("TIME") inside Redis so all 50 pods evaluate against one authoritative clock.',
      svg: '<svg viewBox="0 0 320 80" font-family="Inter,sans-serif"><rect x="16" y="20" width="84" height="36" rx="5" fill="#fef2f2" stroke="#dc2626"/><text x="58" y="42" text-anchor="middle" font-size="10" font-weight="700" fill="#991b1b">Pod A: 10:00:01</text><rect x="118" y="20" width="84" height="36" rx="5" fill="#fef2f2" stroke="#dc2626"/><text x="160" y="42" text-anchor="middle" font-size="10" font-weight="700" fill="#991b1b">Pod B: 10:00:04</text><rect x="220" y="20" width="86" height="36" rx="5" fill="#ecfdf5" stroke="#059669"/><text x="263" y="42" text-anchor="middle" font-size="10" font-weight="700" fill="#065f46">Redis TIME ✓</text></svg>'
    }
  };

  /* Expose so pages can extend TERMS if needed */
  window.OTA_TERMS = TERMS;

  /* Hover tooltip */
  var tip = document.createElement('div');
  tip.className = 'term-tip';
  tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);

  /* Click deep-dive modal */
  var modal = document.createElement('div');
  modal.className = 'term-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.innerHTML =
    '<div class="term-sheet">' +
      '<button type="button" class="term-close" id="termClose">Close &times;</button>' +
      '<p class="term-kicker">Terminology Deep Dive</p>' +
      '<h3 class="term-title" id="termTitle"></h3>' +
      '<p class="term-full" id="termFull"></p>' +
      '<div class="term-fig" id="termFig"></div>' +
      '<div class="term-analogy" id="termAnalogy"></div>' +
      '<p class="term-detail" id="termDetail"></p>' +
      '<p class="term-foot">Press Esc or click outside to close.</p>' +
    '</div>';
  document.body.appendChild(modal);

  var lastFocus = null;

  function showTip(el) {
    var key = el.getAttribute('data-term');
    var t = TERMS[key];
    var text = el.getAttribute('data-tip') || (t && t.short);
    if (!text) return;
    tip.innerHTML = text + '<span class="term-tip-hint">Click for diagram &amp; analogy &rarr;</span>';
    tip.classList.add('on');
    var r = el.getBoundingClientRect();
    var tb = tip.getBoundingClientRect();
    var left = Math.max(10, Math.min(r.left + r.width / 2 - tb.width / 2, window.innerWidth - tb.width - 10));
    var top = r.top - tb.height - 8;
    if (top < 60) top = r.bottom + 8;
    tip.style.left = Math.round(left) + 'px';
    tip.style.top = Math.round(top) + 'px';
  }
  function hideTip() { tip.classList.remove('on'); }

  function openModal(key) {
    var t = TERMS[key];
    if (!t) return;
    document.getElementById('termTitle').textContent = key;
    document.getElementById('termFull').textContent = t.full;
    document.getElementById('termFig').innerHTML = t.svg || '';
    document.getElementById('termFig').style.display = t.svg ? 'block' : 'none';
    document.getElementById('termAnalogy').innerHTML = '<strong>Real-World Analogy</strong>' + t.analogy;
    document.getElementById('termDetail').textContent = t.detail;
    modal.classList.add('on');
    document.getElementById('termClose').focus();
  }
  function closeModal() {
    modal.classList.remove('on');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  document.addEventListener('mouseover', function (e) {
    var el = e.target.closest ? e.target.closest('.term') : null;
    if (el) showTip(el); else hideTip();
  });
  document.addEventListener('focusin', function (e) {
    var el = e.target.closest ? e.target.closest('.term') : null;
    if (el) showTip(el);
  });
  document.addEventListener('focusout', hideTip);
  window.addEventListener('scroll', hideTip, { passive: true });

  document.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('.term') : null;
    if (el) {
      e.preventDefault();
      hideTip();
      lastFocus = el;
      openModal(el.getAttribute('data-term'));
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal.classList.contains('on')) closeModal();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('term')) {
      e.preventDefault();
      hideTip();
      lastFocus = e.target;
      openModal(e.target.getAttribute('data-term'));
    }
  });
  document.getElementById('termClose').addEventListener('click', closeModal);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
})();
