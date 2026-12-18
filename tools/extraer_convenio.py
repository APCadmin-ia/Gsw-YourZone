#!/usr/bin/env python3
"""Convierte el PDF del convenio (BOC) en data/convenio.json: fragmentos cortos por artículo.

Uso:  python3 tools/extraer_convenio.py ruta/al/convenio.pdf
Necesita `pdftotext` (poppler). Salta las tablas económicas (anexos 1 a 4), la clasificación
profesional (disposición novena) y los anexos 7 y 8: el agente no los usa.
El resultado se revisa a mano antes de subirlo: el PDF no siempre se extrae limpio.
"""
import json, re, subprocess, sys, pathlib

RUIDO = re.compile(r'^(Boletín Oficial de Cantabria|JUEVES, 30 DE ENERO|CVE-2025-648|Pág\. ?\d+|boc\.cantabria)')
ART = re.compile(r'^Artículo (\d+)\s*(BIS)?\s*[º°.]?\s*[.:-]*\s*(.*)$', re.I)
DISP = re.compile(r'^(PRIMERA|SEGUNDA|TERCERA|CUARTA|QUINTA|SEXTA|SÉPTIMA|OCTAVA|NOVENA|DÉCIMA|UNDÉCIMA)\. ?- ?(.+)$')
MAX = 620  # caracteres por fragmento


def leer(pdf):
    txt = subprocess.run(['pdftotext', '-layout', pdf, '-'], capture_output=True, text=True, check=True).stdout
    lineas = [re.sub(r'\s+', ' ', l).strip() for l in txt.splitlines()]
    return [l for l in lineas if l and not RUIDO.match(l)]


def trocear(texto):
    """Parte un texto en fragmentos de hasta MAX caracteres, cortando en final de frase."""
    frases = re.split(r'(?<=[.;:])\s+(?=[A-ZÁÉÍÓÚ•\-0-9(])', texto)
    out, cur = [], ''
    for f in frases:
        if cur and len(cur) + len(f) + 1 > MAX:
            out.append(cur); cur = f
        else:
            cur = (cur + ' ' + f).strip()
    if cur:
        out.append(cur)
    return out


def main(pdf):
    L = leer(pdf)
    # El cuerpo empieza en el CAPÍTULO I del texto (la primera vez hay un índice)
    ini = [i for i, l in enumerate(L) if l == 'CAPÍTULO I'][0]
    fin = [i for i, l in enumerate(L) if l.startswith('ANEXO 1.-')][0]
    secciones, cur = [], None
    saltar = False
    ultimo = 0
    for l in L[ini:fin]:
        m = ART.match(l)
        d = DISP.match(l)
        if m and not l.lower().startswith('artículo 37 del estatuto') and (int(m.group(1)) == ultimo + 1 or (m.group(2) and int(m.group(1)) == ultimo)):
            if not m.group(2): ultimo = int(m.group(1))
            cur = {'id': f"art{m.group(1)}{'bis' if m.group(2) else ''}", 'ref': f"Art. {m.group(1)}{' bis' if m.group(2) else ''}", 'titulo': m.group(3).strip(' .-'), 'lineas': []}
            secciones.append(cur); saltar = False; continue
        if d:
            nombre = d.group(1).capitalize()
            cur = {'id': 'disp-' + nombre.lower(), 'ref': f'Disposición final {nombre.lower()}', 'titulo': d.group(2).strip(' .-').capitalize(), 'lineas': []}
            secciones.append(cur)
            saltar = d.group(1) == 'NOVENA'  # clasificación profesional: solo tablas
            continue
        if l.startswith('CAPÍTULO') or l in ('INTERPRETACIÓN DEL CONVENIO', 'DISPOSICIONES FINALES') or re.fullmatch(r'[IVX]+', l):
            if l == 'INTERPRETACIÓN DEL CONVENIO':
                cur = {'id': 'interpretacion', 'ref': 'Interpretación', 'titulo': 'Interpretación del convenio', 'lineas': []}
                secciones.append(cur)
            continue
        if cur and not saltar:
            cur['lineas'].append(l)
    # Anexo 5: solo el texto de después de la tabla de parentescos (la tabla está en js/convenio.js)
    a5 = [i for i, l in enumerate(L) if l.startswith('• Por contraer matrimonio')]
    if a5:
        i = a5[0]
        j = next(k for k in range(i, len(L)) if L[k].startswith('Todos los permisos establecidos en el presente ANEXO 5'))
        secciones.append({'id': 'anexo5', 'ref': 'Anexo 5', 'titulo': 'Permisos retribuidos: otros permisos y reglas', 'lineas': L[i:j + 2]})
    frags = []
    for s in secciones:
        texto = ' '.join(s['lineas'])
        texto = re.sub(r'(\w)- (\w)', r'\1\2', texto)  # palabras partidas por guion de fin de línea
        texto = re.sub(r'\s+', ' ', texto).strip()
        if len(texto) < 25:
            continue
        for n, t in enumerate(trocear(texto), 1):
            frags.append({'id': f"{s['id']}-{n}", 'ref': s['ref'], 'titulo': s['titulo'], 'texto': t})
    out = {'formato': 'convenio-fragmentos', 'version': 1,
           'titulo': 'IX Convenio Colectivo de Global Steel Wire, S.A.',
           'fuente': 'BOC núm. 20, de 30 de enero de 2025 (CVE-2025-648)',
           'vigencia': 'Del 1 de enero de 2024 al 31 de diciembre de 2026, prorrogado hasta que entre en vigor el siguiente',
           'fragmentos': frags}
    destino = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'convenio.json'
    destino.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(len(secciones), 'secciones', len(frags), 'fragmentos', destino.stat().st_size, 'bytes')


if __name__ == '__main__':
    main(sys.argv[1])
