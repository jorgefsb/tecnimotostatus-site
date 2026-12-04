// Fechas visibles de status.tecnimoto.mx: "Revisado al" y "Cifras al".
//
// Vive FUERA del payload cifrado: actualizar las fechas no pide recifrar
// ni hacer deploy. La rutina semanal (lunes 7:00 MX) solo escribe una llave
// en KV:
//   wrangler kv key put --binding STATUS_META meta \
//     '{"revisado":"2026-12-07","cifras":"2026-10-23"}' --remote
// "revisado" = último lunes en que alguien revisó las carpetas de dinero.
// "cifras"   = fecha de la última evidencia de dinero que entró al payload.
// Solo fechas. Cero montos, cero CLABE: esto se ve sin contraseña.
//
// Si no hay binding o la llave falta o viene mal, la página sale tal cual.

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export async function readMeta(env) {
  try {
    const kv = env && env.STATUS_META;
    if (!kv) return null;
    const m = await kv.get("meta", "json");
    if (!m || typeof m !== "object") return null;
    const out = {};
    if (ISO.test(m.revisado || "")) out.revisado = m.revisado;
    if (ISO.test(m.cifras || "")) out.cifras = m.cifras;
    return out.revisado || out.cifras ? out : null;
  } catch (_) {
    return null;
  }
}

// Inyecta un script chico antes de </body>. No toca el HTML original:
// reescribe el texto de #lockMeta (pantalla de acceso) y de .fresh
// (tablero abierto) cada vez que la página los pinta o cambia de idioma.
export function injectMeta(html, meta) {
  if (!meta) return html;
  const fallback = (html.match(/const LAST_ISO = "(\d{4}-\d{2}-\d{2})"/) || [])[1] || "";
  const data = JSON.stringify({
    revisado: meta.revisado || "",
    cifras: meta.cifras || fallback,
  });
  const script = `<script>
(() => {
  const M = ${data};
  const txt = {
    es: { r: "Revisado al {d}", c: "Cifras al {d}" },
    en: { r: "Checked {d}", c: "Figures as of {d}" }
  };
  const fmt = (iso, lang) => {
    if (!iso) return "";
    const [y, m, d] = iso.split("-").map(Number);
    return new Intl.DateTimeFormat(lang === "en" ? "en-US" : "es-MX",
      { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
      .format(new Date(Date.UTC(y, m - 1, d)));
  };
  const line = () => {
    const lang = (document.documentElement.lang || "es").slice(0, 2) === "en" ? "en" : "es";
    const t = txt[lang], parts = [];
    if (M.revisado) parts.push(t.r.replace("{d}", fmt(M.revisado, lang)));
    if (M.cifras) parts.push(t.c.replace("{d}", fmt(M.cifras, lang)));
    return parts.join(" · ") + ".";
  };
  let busy = false;
  const paint = () => {
    if (busy) return;
    busy = true;
    const want = line();
    document.querySelectorAll("#lockMeta, .fresh").forEach(el => {
      if (el.textContent !== want) el.textContent = want;
    });
    busy = false;
  };
  paint();
  new MutationObserver(paint).observe(document.body,
    { childList: true, subtree: true, characterData: true });
})();
</script>`;
  return html.includes("</body>") ? html.replace("</body>", script + "\n</body>") : html + script;
}
