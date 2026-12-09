/* Panel RSA · aplica el tono y la apariencia guardados antes del primer pintado (sin parpadeo).
   Misma lógica que src/lib/tema.ts (clave 'panel-rsa:tema'). Archivo propio: la CSP no permite scripts en línea. */
(function () {
  var fondos = { cielo: '#eef7fb', lavanda: '#f4f2fb', menta: '#eef8f3', melocoton: '#fcf3ee', rosa: '#fcf1f5' }
  var tono = 'cielo'
  var apariencia = 'auto'
  try {
    var t = JSON.parse(localStorage.getItem('panel-rsa:tema') || 'null')
    if (t && fondos[t.tono]) tono = t.tono
    if (t && (t.apariencia === 'claro' || t.apariencia === 'oscuro')) apariencia = t.apariencia
  } catch (e) {}
  var raiz = document.documentElement
  raiz.setAttribute('data-tono', tono)
  if (apariencia !== 'auto') raiz.setAttribute('data-apariencia', apariencia)
  var oscuro = apariencia === 'oscuro'
  try {
    if (apariencia === 'auto') oscuro = window.matchMedia('(prefers-color-scheme: dark)').matches
  } catch (e) {}
  var meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', oscuro ? '#0b0f14' : fondos[tono])
})()
