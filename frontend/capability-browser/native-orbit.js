// Interactive artwork for 工作概览. The shared data-app-route handler owns navigation.
(function () {
  const components = (window.sapdComponents = window.sapdComponents || {});
  const artwork = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 260" fill="none" role="group" aria-label="知识导航">
  <defs>
    <radialGradient id="sapdAura" cx="50%" cy="50%" r="54%">
      <stop offset="0%" stop-color="#2890ff" stop-opacity="0.22"/>
      <stop offset="48%" stop-color="#0d8a8c" stop-opacity="0.10"/>
      <stop offset="78%" stop-color="#5856d6" stop-opacity="0.05"/>
      <stop offset="100%" stop-color="#2890ff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="coreGlow" cx="50%" cy="46%" r="50%">
      <stop offset="0%" stop-color="#3fa0ff" stop-opacity="0.40"/>
      <stop offset="55%" stop-color="#0071e3" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="#0071e3" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="ringBlue" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#3da2ff" stop-opacity="0.88"/>
      <stop offset="100%" stop-color="#0066db" stop-opacity="0.24"/>
    </linearGradient>
    <linearGradient id="ringTeal" x1="100%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#2ac6c3" stop-opacity="0.82"/>
      <stop offset="100%" stop-color="#0b8486" stop-opacity="0.18"/>
    </linearGradient>
    <linearGradient id="ringGold" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#f2b24c" stop-opacity="0.86"/>
      <stop offset="100%" stop-color="#c27616" stop-opacity="0.20"/>
    </linearGradient>
    <linearGradient id="ringIndigo" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#8b86ff" stop-opacity="0.80"/>
      <stop offset="100%" stop-color="#504cc9" stop-opacity="0.18"/>
    </linearGradient>
    <linearGradient id="glassCard" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.96"/>
      <stop offset="100%" stop-color="#edf4fc" stop-opacity="0.84"/>
    </linearGradient>
    <linearGradient id="glassRim" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.98"/>
      <stop offset="50%" stop-color="#b8d4f5" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#7da7dc" stop-opacity="0.35"/>
    </linearGradient>
    <linearGradient id="shieldShell" x1="15%" y1="5%" x2="85%" y2="95%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.96"/>
      <stop offset="45%" stop-color="#e8f3ff" stop-opacity="0.88"/>
      <stop offset="100%" stop-color="#d2e6fb" stop-opacity="0.78"/>
    </linearGradient>
    <linearGradient id="shieldCoreL" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#48a7ff"/>
      <stop offset="100%" stop-color="#0066db"/>
    </linearGradient>
    <linearGradient id="shieldCoreR" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1d85f5"/>
      <stop offset="100%" stop-color="#004db3"/>
    </linearGradient>
    <linearGradient id="jewelBlue" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#52b0ff"/>
      <stop offset="100%" stop-color="#006be0"/>
    </linearGradient>
    <linearGradient id="jewelTeal" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#38cbc7"/>
      <stop offset="100%" stop-color="#0a8486"/>
    </linearGradient>
    <linearGradient id="jewelIndigo" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#928eff"/>
      <stop offset="100%" stop-color="#504cc9"/>
    </linearGradient>
    <linearGradient id="jewelAmber" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#f7b652"/>
      <stop offset="100%" stop-color="#c97312"/>
    </linearGradient>
    <filter id="softElev" x="-20%" y="-20%" width="140%" height="145%">
      <feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="#14325c" flood-opacity="0.14"/>
    </filter>
    <filter id="coreElev" x="-25%" y="-25%" width="150%" height="155%">
      <feDropShadow dx="0" dy="10" stdDeviation="11" flood-color="#0055c4" flood-opacity="0.26"/>
    </filter>
  </defs>
  <ellipse cx="210" cy="130" rx="192" ry="116" fill="url(#sapdAura)"/>
  <g stroke="#294870" stroke-opacity="0.11" stroke-width="0.75">
    <line x1="28" y1="130" x2="392" y2="130" stroke-dasharray="2 5"/>
    <line x1="210" y1="14" x2="210" y2="246" stroke-dasharray="2 5"/>
    <path d="M18 28 H30 M24 22 V34"/>
    <path d="M390 28 H402 M396 22 V34"/>
    <path d="M18 232 H30 M24 226 V238"/>
    <path d="M390 232 H402 M396 226 V238"/>
  </g>
  <g>
    <circle cx="210" cy="130" r="108" stroke="#31527d" stroke-opacity="0.12" stroke-width="1" stroke-dasharray="2 6"/>
    <circle cx="210" cy="130" r="88" stroke="#31527d" stroke-opacity="0.15" stroke-width="1"/>
    <circle cx="210" cy="130" r="68" stroke="#0071e3" stroke-opacity="0.16" stroke-width="1" stroke-dasharray="4 4"/>
    <circle cx="210" cy="130" r="49" stroke="#0071e3" stroke-opacity="0.24" stroke-width="1.2"/>
    <path d="M210 22 A108 108 0 0 1 312 94" stroke="url(#ringIndigo)" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M308 175 A108 108 0 0 1 174 232" stroke="url(#ringGold)" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M124 196 A108 108 0 0 1 108 94" stroke="url(#ringTeal)" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M140 50 A88 88 0 0 1 286 84" stroke="url(#ringBlue)" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M276 186 A88 88 0 0 1 134 174" stroke="url(#ringTeal)" stroke-width="1.8" stroke-linecap="round"/>
    <g stroke="#285080" stroke-opacity="0.26" stroke-width="1.1" stroke-linecap="round">
      <line x1="210" y1="18" x2="210" y2="25"/>
      <line x1="210" y1="235" x2="210" y2="242"/>
      <line x1="98" y1="130" x2="105" y2="130"/>
      <line x1="315" y1="130" x2="322" y2="130"/>
      <line x1="131" y1="51" x2="136" y2="56"/>
      <line x1="289" y1="51" x2="284" y2="56"/>
      <line x1="131" y1="209" x2="136" y2="204"/>
      <line x1="289" y1="209" x2="284" y2="204"/>
    </g>
  </g>
  <g stroke-linecap="round" fill="none">
    <path d="M92 66 C136 66, 152 104, 178 118" stroke="url(#ringBlue)" stroke-width="1.7"/>
    <path d="M92 194 C138 194, 154 156, 178 142" stroke="url(#ringTeal)" stroke-width="1.7"/>
    <path d="M328 66 C284 66, 268 104, 242 118" stroke="url(#ringIndigo)" stroke-width="1.7"/>
    <path d="M328 194 C282 194, 266 156, 242 142" stroke="url(#ringGold)" stroke-width="1.7"/>
  </g>
  <g>
    <circle cx="144" cy="91" r="3.4" fill="#ffffff" stroke="#0071e3" stroke-width="1.8"/>
    <circle cx="146" cy="168" r="3.4" fill="#ffffff" stroke="#0d8a8c" stroke-width="1.8"/>
    <circle cx="276" cy="91" r="3.4" fill="#ffffff" stroke="#5856d6" stroke-width="1.8"/>
    <circle cx="274" cy="168" r="3.4" fill="#ffffff" stroke="#c27616" stroke-width="1.8"/>
    <circle cx="312" cy="94" r="2.6" fill="#5856d6" fill-opacity="0.72"/>
    <circle cx="108" cy="94" r="2.6" fill="#0d8a8c" fill-opacity="0.72"/>
    <circle cx="174" cy="232" r="2.6" fill="#c27616" fill-opacity="0.76"/>
  </g>
  <g data-app-route="/capability-mapping" data-ring="Blue" role="button" tabindex="0" aria-label="安全能力映射" filter="url(#softElev)">
    <title>安全能力映射</title>
    <rect x="24" y="40" width="76" height="52" rx="13" fill="url(#glassCard)" stroke="url(#glassRim)" stroke-width="1.2"/>
    <rect x="33" y="49" width="26" height="26" rx="7" fill="url(#jewelBlue)"/>
    <path d="M46 56 L53 60 L46 64 L39 60 Z M39 63.5 L46 67.5 L53 63.5" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="65" y="54" width="25" height="4.5" rx="2.25" fill="#1b2c44" fill-opacity="0.78"/>
    <rect x="65" y="63" width="18" height="3.5" rx="1.75" fill="#0071e3" fill-opacity="0.45"/>
    <rect x="33" y="81" width="57" height="3" rx="1.5" fill="#0071e3" fill-opacity="0.16"/>
    <rect x="33" y="81" width="38" height="3" rx="1.5" fill="#0071e3" fill-opacity="0.76"/>
  </g>
  <g data-app-route="/environment-mapping" data-ring="Teal" role="button" tabindex="0" aria-label="环境安全能力映射" filter="url(#softElev)">
    <title>环境安全能力映射</title>
    <rect x="24" y="168" width="76" height="52" rx="13" fill="url(#glassCard)" stroke="url(#glassRim)" stroke-width="1.2"/>
    <rect x="33" y="177" width="26" height="26" rx="7" fill="url(#jewelTeal)"/>
    <circle cx="42" cy="186" r="2.3" fill="#ffffff"/>
    <circle cx="51" cy="186" r="2.3" fill="#ffffff"/>
    <circle cx="46.5" cy="194" r="2.3" fill="#ffffff"/>
    <path d="M44 186 H49 M43.2 188 L45.5 192 M49.8 188 L47.5 192" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round"/>
    <rect x="65" y="182" width="24" height="4.5" rx="2.25" fill="#1b2c44" fill-opacity="0.78"/>
    <rect x="65" y="191" width="20" height="3.5" rx="1.75" fill="#0d8a8c" fill-opacity="0.50"/>
    <rect x="33" y="209" width="16" height="3.5" rx="1.75" fill="#0d8a8c" fill-opacity="0.75"/>
    <rect x="52" y="209" width="12" height="3.5" rx="1.75" fill="#0d8a8c" fill-opacity="0.38"/>
    <rect x="67" y="209" width="22" height="3.5" rx="1.75" fill="#0d8a8c" fill-opacity="0.22"/>
  </g>
  <g data-app-route="/development-security" data-ring="Indigo" role="button" tabindex="0" aria-label="安全开发生命周期" filter="url(#softElev)">
    <title>安全开发生命周期</title>
    <rect x="320" y="40" width="76" height="52" rx="13" fill="url(#glassCard)" stroke="url(#glassRim)" stroke-width="1.2"/>
    <rect x="329" y="49" width="26" height="26" rx="7" fill="url(#jewelIndigo)"/>
    <path d="M337 62 A5.5 5.5 0 0 1 346.5 58 M347 62 A5.5 5.5 0 0 1 337.5 66" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M345 55.8 L347.4 58.2 L344.2 59.4 M339 68.2 L336.6 65.8 L339.8 64.6" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="361" y="54" width="25" height="4.5" rx="2.25" fill="#1b2c44" fill-opacity="0.78"/>
    <rect x="361" y="63" width="17" height="3.5" rx="1.75" fill="#5856d6" fill-opacity="0.48"/>
    <g fill="#5856d6">
      <rect x="329" y="81" width="11" height="3.2" rx="1.6" fill-opacity="0.88"/>
      <rect x="342" y="81" width="11" height="3.2" rx="1.6" fill-opacity="0.62"/>
      <rect x="355" y="81" width="11" height="3.2" rx="1.6" fill-opacity="0.38"/>
      <rect x="368" y="81" width="18" height="3.2" rx="1.6" fill-opacity="0.18"/>
    </g>
  </g>
  <g data-app-route="/standards" data-ring="Gold" role="button" tabindex="0" aria-label="安全标准 / 框架" filter="url(#softElev)">
    <title>安全标准 / 框架</title>
    <rect x="320" y="168" width="76" height="52" rx="13" fill="url(#glassCard)" stroke="url(#glassRim)" stroke-width="1.2"/>
    <rect x="329" y="177" width="26" height="26" rx="7" fill="url(#jewelAmber)"/>
    <path d="M337.5 190.5 L340.8 193.8 L347 186.8" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    <g>
      <rect x="361" y="195" width="4.5" height="8" rx="1.5" fill="#0071e3" fill-opacity="0.35"/>
      <rect x="367.5" y="191" width="4.5" height="12" rx="1.5" fill="#0071e3" fill-opacity="0.62"/>
      <rect x="374" y="186" width="4.5" height="17" rx="1.5" fill="#1f8a5b" fill-opacity="0.78"/>
      <rect x="380.5" y="181" width="4.5" height="22" rx="1.5" fill="#c27616" fill-opacity="0.86"/>
    </g>
    <rect x="329" y="209" width="56" height="3" rx="1.5" fill="#c27616" fill-opacity="0.20"/>
    <rect x="329" y="209" width="41" height="3" rx="1.5" fill="#c27616" fill-opacity="0.78"/>
  </g>
  <circle cx="210" cy="130" r="62" fill="url(#coreGlow)"/>
  <g filter="url(#coreElev)">
    <path d="M210 74 L250 89 C252 89.8 253.5 91.7 253.5 93.8 V129 C253.5 157.5 234.5 177.5 210 187 C185.5 177.5 166.5 157.5 166.5 129 V93.8 C166.5 91.7 168 89.8 170 89 L210 74 Z" fill="url(#shieldShell)" stroke="url(#glassRim)" stroke-width="1.5"/>
    <path d="M210 86 L177 98.5 V127.5 C177 149.8 191.5 165.8 210 174 V86 Z" fill="url(#shieldCoreL)"/>
    <path d="M210 86 L243 98.5 V127.5 C243 149.8 228.5 165.8 210 174 V86 Z" fill="url(#shieldCoreR)"/>
    <path d="M210 87.5 L178.5 99.5 V114 C194 108 216 105 241.5 110 V99.5 L210 87.5 Z" fill="#ffffff" fill-opacity="0.22"/>
    <path d="M210 104 L228 114.5 L210 125 L192 114.5 Z" fill="#ffffff" fill-opacity="0.92"/>
    <path d="M192 124.5 L210 135 L228 124.5" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.90"/>
    <path d="M196 135.5 L210 144 L224 135.5" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.65"/>
    <circle cx="210" cy="114.5" r="3" fill="#0066db"/>
  </g>
  <path d="M254 81 L255.8 86.2 L261 88 L255.8 89.8 L254 95 L252.2 89.8 L247 88 L252.2 86.2 Z" fill="#ffffff" fill-opacity="0.96"/>
  <circle cx="164" cy="170" r="2.2" fill="#3da2ff" fill-opacity="0.68"/>
</svg>`;

  // Bind to the stable workspace once. Summary refreshes replace only the
  // dashboard panel, so listeners never hold on to an old SVG or route.
  const bound = new WeakSet();
  function bind(root) {
    if (bound.has(root)) return;
    bound.add(root);

    function highlight(target) {
      const svg = root.querySelector(".r3-orbit svg");
      if (!svg) return;
      const route = target?.closest && root.contains(target) && target.closest("[data-app-route]")?.dataset.appRoute;
      let ring = "";
      for (const node of svg.querySelectorAll("g[data-app-route]")) {
        const active = node.dataset.appRoute === route;
        node.classList.toggle("lit", active);
        if (active) ring = node.dataset.ring;
      }
      svg.classList.toggle("beacon", Boolean(route && !ring));
      for (const line of svg.querySelectorAll('path[stroke^="url(#ring"]')) {
        line.classList.toggle("lit", line.getAttribute("stroke") === `url(#ring${ring})`);
      }
    }

    for (const type of ["pointerover", "focusin"]) {
      root.addEventListener(type, (event) => highlight(event.target));
    }
    for (const type of ["pointerout", "focusout"]) {
      root.addEventListener(type, (event) => highlight(event.relatedTarget));
    }
    root.addEventListener("keydown", (event) => {
      if (event.defaultPrevented || (event.key !== "Enter" && event.key !== " ")) return;
      const button = event.target.closest?.(".r3-orbit g[data-app-route]");
      if (!button) return;
      event.preventDefault();
      if (!event.repeat) button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
  }

  components.DashboardOrbit = { render: () => artwork, bind };
})();
