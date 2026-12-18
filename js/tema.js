// Aplica el tema y el tamaño de texto antes de pintar para evitar parpadeos (archivo aparte por la política de seguridad)
(function () {
  var t = localStorage.getItem('gsw.tema') || 'auto';
  document.documentElement.dataset.tema = t;
  var e = { pequeno: 0.9, mediano: 1, grande: 1.12 }[localStorage.getItem('gsw.texto') || 'mediano'] || 1;
  document.documentElement.style.setProperty('--esc', e);
})();
