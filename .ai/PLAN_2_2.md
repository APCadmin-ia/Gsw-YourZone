# Plan de la versión 2.2 (borrador para revisión)

Objetivo: (1) navegación lateral desplegable, (2) nueva sección económica «Mi nómina» (desglose mensual de lo que se debería cobrar y por qué), (3) base de datos económicos fácil de actualizar. Sin IA, todo en el móvil, sin datos personales en el repositorio ni en la hoja de registro.

## 1. Menú lateral desplegable (independiente de lo económico)
- Móvil: botón de tres rayas arriba a la izquierda abre/cierra un panel lateral con icono + nombre de cada sección. Cerrado = oculto del todo. Se abre y se cierra deslizando (abrir: desde el borde izquierdo hacia el centro; cerrar: hacia la izquierda o tocando fuera).
- Escritorio (≥ 900 px, ratón): se mantiene el menú lateral fijo actual; el desplegable es solo para móvil.
- Se quita la barra inferior en móvil.
- Riesgos a revisar: (a) el deslizamiento entre secciones que ya existe (touchstart en `app.js`) choca con el gesto del borde: con el menú, el deslizamiento horizontal entre secciones se elimina o se limita; (b) el gesto «atrás» del sistema (Android/iOS) también nace en el borde izquierdo: el botón siempre es la vía principal y el gesto una ayuda, con zona de arranque estrecha; (c) accesibilidad: foco, Esc, `aria-expanded`, `prefers-reduced-motion`; (d) los recorridos de ayuda apuntan a `data-id="nav"`; (e) rem, no px; probar viewport 980 con puntero táctil y escritorio 1280/1600.

## 2. Sección «Mi nómina» (nombre a decidir; propuesta: «Mi nómina»)
Selector de mes. Para cada mes: lista de conceptos con importe y una frase de por qué («8 noches × 4,46 € de plus de nocturnidad»). Marca cada importe como **cálculo firme** o **estimación** (cuando la regla aún no esté confirmada).
Motor común a los tres perfiles; cambian las entradas:
- Relevos: noches, sábados/domingos/festivos trabajados, salidas (permiso no retribuido), horas extra si las hay, bajas.
- H. oficina: laborables, horas extra (ya apuntadas), vacaciones, bajas. Sin nocturnos ni festivos.
- Eventual: días apuntados (turno, noche, festivo).
Datos económicos del usuario (guardados solo en el móvil, en Ajustes > Datos económicos): escalón, categoría de quinquenios, fecha de antigüedad (los quinquenios salen de ahí), puntos del plus TPP, y opcionalmente % de IRPF y % de Seguridad Social. Así no se depende de tener la lista completa de puestos; con ella más adelante se podrán proponer automáticamente.
**Historial de parámetros del usuario:** escalón, categoría, puntos TPP y % de IRPF se guardan como una lista con fecha de efecto («desde tal mes»), y cada mes se calcula con los valores vigentes en ese mes. Prueba obligatoria: cambiar de escalón no altera los meses anteriores. (Hallazgo de la revisión de Codex.)
Neto estimado solo si el usuario ha escrito su % de IRPF (campo junto al selector de mes, con aviso de que es orientativo). Sin ese dato se muestra el bruto.

### Pagas extraordinarias (art. 21)
Cuatro pagas (marzo, julio, octubre y diciembre; se abonan el día 15) con ventanas de devengo propias: marzo (1 oct – 31 mar), julio (1 ene – 30 jun), octubre (1 abr – 30 sep), diciembre (1 jul – 31 dic). Importe = precio × % de tiempo devengado, sin contar ausencias por sanción, huelga, permiso no retribuido (salidas) ni faltas injustificadas; más la antigüedad. La app solo puede calcular el % si tiene el historial del semestre (altas, salidas, bajas): si falta, la paga se muestra como **no calculable** (con el importe completo como referencia), nunca como cifra firme. (Hallazgo de la revisión de Codex; confirmado por una nómina real de paga de diciembre con 99,12 %.)

## 3. Comparar con la nómina real
- Fase 1 (propuesta): formulario corto donde el usuario escribe 4-6 importes de su nómina (devengos totales, nocturnidad, festivos, horas extra…) y la app dice dónde hay diferencia y la posible causa. Sin leer documentos.
- Fase 2 (evaluar con 3-4 nóminas reales): leer el PDF en el móvil (capa de texto) con una librería. Fotos y escaneados con OCR: descartado por tamaño, lentitud y falta de fiabilidad.

## 4. Datos económicos fáciles de actualizar
- Un archivo `data/economico.json` con vigencias (desde/hasta): tabla salarial por escalón, quinquenios por categoría, plus TPP, porcentajes del convenio (nocturnidad, SDF, horas extra 75 %, 16 pagas, 1696 h). Cada tabla guarda su fuente y el factor respecto a la anterior.
- Carga «primero red» como el calendario, y prueba automática que valida forma, rangos y coherencia (p. ej. que cada valor ≈ tabla anterior × factor).
- Actualizar = sustituir el archivo en un PR. Una pantalla de administración queda para más adelante.

## 5. Pendiente de confirmar (con una nómina MENSUAL real)
- Plus nocturno: ¿por hora (tabla) o por jornada nocturna (art. 17)? Plus SDF: ¿por hora (tabla) o único por día (art. 18)?
- Cálculo exacto de la hora extra con antigüedad: (base mes + quinquenios mes) × 16 / 1696 × 1,75.
- Cómo se descuentan las salidas (permiso no retribuido) y en qué conceptos aparecen; cómo se pagan las bajas (art. 86).
- Escala del eventual en los primeros 24 meses (art. 24).
- Lista de puestos con puntos TPP y categoría de quinquenios (opcional para la primera versión).

## Qué se puede hacer ya / qué no
- Ya: menú lateral; datos económicos en JSON + pruebas; sección con salario fijo, 16 pagas, antigüedad y plus por conteo de días (marcado «estimación» lo no confirmado); comparación manual.
- Después de la nómina mensual: confirmar plus nocturno, SDF, horas extra y descuentos; quitar la etiqueta «estimación».
- Más adelante: lectura de PDF, lista de puestos, pantalla de administración, tablas futuras.
