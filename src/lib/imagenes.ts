// Imágenes para compartir en redes (Facebook/Instagram) generadas en el build.
//  - 'post': 1080×1350 (4:5), el formato que más espacio ocupa en el feed.
//  - 'og':   1200×630, vista previa de enlaces (og:image).
//  - 'horizontal': 1920×1080 (16:9), para el cuadro de eliminatoria.
// Se dibujan con Satori, que convierte el texto en trazos con las fuentes de
// src/assets/fonts: el resultado no depende de las fuentes del servidor.
import { readFileSync } from 'node:fs';
import satori from 'satori';
import sharp from 'sharp';
import { datos, fechaSinAnio, iniciales, type Datos } from './datos';
import { equipoDelGol, estadisticasPlantillas, ladosDelCuadro, NOMBRE_FASE, type LadoLlave, type Llave } from './estadisticas';

export type Formato = 'post' | 'og' | 'horizontal';
export const TAMANO: Record<Formato, { ancho: number; alto: number }> = {
  post: { ancho: 1080, alto: 1350 },
  og: { ancho: 1200, alto: 630 },
  horizontal: { ancho: 1920, alto: 1080 },
};

const C = {
  oro: '#e2b33a',
  oroClaro: '#fbe045',
  cancha: '#1c1a17',
  oscuro: '#0a0907',
  blanco: '#ffffff',
  tenue: 'rgba(255,255,255,0.62)',
  linea: 'rgba(255,255,255,0.12)',
  panel: 'rgba(255,255,255,0.06)',
};

// ── Mini "JSX" para Satori ────────────────────────────────────────────────────
type Hijo = Nodo | string | number | null | undefined | false | Hijo[];
interface Nodo {
  type: string;
  props: Record<string, unknown>;
}
type Estilo = Record<string, string | number>;

function h(type: string, style: Estilo, ...hijos: Hijo[]): Nodo {
  const children = hijos.flat(Infinity as 1).filter((x) => x != null && x !== false) as (Nodo | string | number)[];
  const base = type === 'div' ? { display: 'flex', boxSizing: 'border-box' } : {};
  return { type, props: { style: { ...base, ...style }, children: children.map((c) => (typeof c === 'number' ? String(c) : c)) } };
}
const img = (src: string, size: number, style: Estilo = {}): Nodo => ({
  type: 'img',
  props: { src, width: size, height: size, style: { width: size, height: size, ...style } },
});
const texto = (s: Estilo, t: string | number) => h('div', s, String(t));
const unaLinea: Estilo = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };
const titular = (size: number, extra: Estilo = {}): Estilo => ({
  fontFamily: 'Barlow Condensed',
  fontWeight: 700,
  fontSize: size,
  lineHeight: 1,
  textTransform: 'uppercase',
  ...extra,
});

// ── Recursos ─────────────────────────────────────────────────────────────────
// Ruta relativa a la raíz del proyecto (el build se ejecuta desde ahí, igual que sharp('public/...')).
const fuente = (f: string) => readFileSync(`src/assets/fonts/${f}`);
let fuentes: Parameters<typeof satori>[1]['fonts'] | undefined;
function cargarFuentes() {
  return (fuentes ??= [
    { name: 'Barlow', data: fuente('Barlow-Regular.ttf'), weight: 400, style: 'normal' },
    { name: 'Barlow', data: fuente('Barlow-SemiBold.ttf'), weight: 600, style: 'normal' },
    { name: 'Barlow', data: fuente('Barlow-Bold.ttf'), weight: 700, style: 'normal' },
    { name: 'Barlow Condensed', data: fuente('BarlowCondensed-SemiBold.ttf'), weight: 600, style: 'normal' },
    { name: 'Barlow Condensed', data: fuente('BarlowCondensed-Bold.ttf'), weight: 700, style: 'normal' },
  ]);
}

const cacheImg = new Map<string, Promise<string>>();
/** Imagen de public/ como data URI, al doble del tamaño en que se dibuja. */
function dataUri(ruta: string, size: number, recorte: 'contain' | 'cover') {
  const clave = `${ruta}|${size}|${recorte}`;
  if (!cacheImg.has(clave)) {
    cacheImg.set(
      clave,
      (async () => {
        let s = sharp(`public${ruta}`).resize(size * 2, size * 2, { fit: recorte, background: { r: 0, g: 0, b: 0, alpha: 0 } });
        const buf = recorte === 'cover' ? await s.jpeg({ quality: 85 }).toBuffer() : await s.png().toBuffer();
        return `data:image/${recorte === 'cover' ? 'jpeg' : 'png'};base64,${buf.toString('base64')}`;
      })(),
    );
  }
  return cacheImg.get(clave)!;
}

type Equipo = Datos['equipos'][number];
type Jugador = Datos['jugadores'][number];

/** Escudo en círculo blanco, o círculo del color del equipo con sus iniciales. */
async function escudo(e: Equipo, size: number, proporcion = 0.84): Promise<Nodo> {
  if (e.logo) {
    // 0.7 o menos: un logo cuadrado cabe completo dentro del círculo.
    const interior = Math.round(size * proporcion);
    return h('div', { width: size, height: size, borderRadius: size, background: C.blanco, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }, img(await dataUri(e.logo, interior, 'contain'), interior));
  }
  return h(
    'div',
    { width: size, height: size, borderRadius: size, background: e.color, alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: `2px solid ${C.blanco}` },
    texto(titular(Math.round(size * 0.4)), iniciales(e.nombre)),
  );
}

async function foto(j: Jugador, size: number, borde = C.oro): Promise<Nodo> {
  const marco: Estilo = { width: size, height: size, borderRadius: size, border: `4px solid ${borde}`, flexShrink: 0, overflow: 'hidden' };
  if (j.foto) return h('div', marco, img(await dataUri(j.foto, size, 'cover'), size - 8, { objectFit: 'cover' }));
  return h('div', { ...marco, background: C.cancha, alignItems: 'center', justifyContent: 'center' }, texto(titular(size * 0.4, { color: C.oro }), j.numero ?? '?'));
}

// ── Marcos ───────────────────────────────────────────────────────────────────
const dominio = () => new URL(import.meta.env.SITE ?? 'https://supercopanr.solofutbolamateur.com').host;

async function marcoPost(d: Datos, titulo: string, subtitulo: string | undefined, contenido: Hijo): Promise<Nodo> {
  const { ancho, alto } = TAMANO.post;
  return h(
    'div',
    {
      width: ancho,
      height: alto,
      flexDirection: 'column',
      padding: '56px 64px 44px',
      color: C.blanco,
      fontFamily: 'Barlow',
      backgroundColor: C.oscuro,
      backgroundImage: `radial-gradient(circle at 100% 0%, rgba(226,179,58,0.28), rgba(226,179,58,0) 45%), linear-gradient(160deg, ${C.cancha}, ${C.oscuro} 65%)`,
    },
    h(
      'div',
      { alignItems: 'center', gap: 28 },
      img(await dataUri('/logo-oficial.jpg', 120, 'cover'), 120, { borderRadius: 120, border: `4px solid ${C.oro}` }),
      h(
        'div',
        { flexDirection: 'column', flex: 1 },
        texto(titular(28, { color: C.oro, letterSpacing: 3, fontWeight: 600 }), `${d.torneo.nombre} ${d.torneo.temporada}`),
        texto(titular(titulo.length > 16 ? 72 : 84, { marginTop: 4 }), titulo),
        subtitulo ? texto({ fontSize: 28, color: C.tenue, marginTop: 6 }, subtitulo) : null,
      ),
    ),
    h('div', { width: 140, height: 6, background: C.oro, borderRadius: 3, marginTop: 22, marginBottom: 26, flexShrink: 0 }),
    // Área de contenido: ~1040 px de alto.
    h('div', { flex: 1, flexDirection: 'column', minHeight: 0, overflow: 'hidden' }, contenido),
    h(
      'div',
      { justifyContent: 'space-between', alignItems: 'center', borderTop: `2px solid ${C.linea}`, paddingTop: 18, marginTop: 20, flexShrink: 0 },
      texto(titular(30, { color: C.oro, textTransform: 'none', letterSpacing: 1 }), dominio()),
      texto({ fontSize: 24, color: C.tenue }, `${d.torneo.edicion} · ${d.torneo.sede_general.split(',')[0]}`),
    ),
  );
}

async function marcoHorizontal(d: Datos, titulo: string, subtitulo: string, contenido: Hijo): Promise<Nodo> {
  const { ancho, alto } = TAMANO.horizontal;
  return h(
    'div',
    {
      width: ancho,
      height: alto,
      flexDirection: 'column',
      padding: '40px 48px 30px',
      color: C.blanco,
      fontFamily: 'Barlow',
      backgroundColor: C.oscuro,
      backgroundImage: `radial-gradient(circle at 50% 55%, rgba(226,179,58,0.22), rgba(226,179,58,0) 40%), linear-gradient(160deg, ${C.cancha}, ${C.oscuro} 65%)`,
    },
    h(
      'div',
      { alignItems: 'center', gap: 24, flexShrink: 0 },
      img(await dataUri('/logo-oficial.jpg', 96, 'cover'), 96, { borderRadius: 96, border: `4px solid ${C.oro}` }),
      h(
        'div',
        { flexDirection: 'column', flex: 1 },
        texto(titular(26, { color: C.oro, letterSpacing: 3, fontWeight: 600 }), `${d.torneo.nombre} ${d.torneo.temporada}`),
        texto(titular(72, { marginTop: 2 }), titulo),
      ),
      texto({ fontSize: 26, color: C.tenue, maxWidth: 640, textAlign: 'right', justifyContent: 'flex-end', lineHeight: 1.25 }, subtitulo),
    ),
    h('div', { height: 4, background: C.oro, borderRadius: 2, marginTop: 18, marginBottom: 12, flexShrink: 0, width: 140 }),
    h('div', { flex: 1, minHeight: 0 }, contenido),
    h(
      'div',
      { justifyContent: 'space-between', alignItems: 'center', borderTop: `2px solid ${C.linea}`, paddingTop: 14, marginTop: 12, flexShrink: 0 },
      texto(titular(28, { color: C.oro, textTransform: 'none', letterSpacing: 1 }), dominio()),
      texto({ fontSize: 22, color: C.tenue }, `${d.torneo.edicion} · ${d.torneo.sede_general.split(',')[0]}`),
    ),
  );
}

async function marcoOg(d: Datos, titulo: string, subtitulo: string, cifras: [string, string][]): Promise<Nodo> {
  const { ancho, alto } = TAMANO.og;
  return h(
    'div',
    {
      width: ancho,
      height: alto,
      padding: '56px 64px',
      alignItems: 'center',
      gap: 48,
      color: C.blanco,
      fontFamily: 'Barlow',
      backgroundColor: C.oscuro,
      backgroundImage: `radial-gradient(circle at 100% 0%, rgba(226,179,58,0.3), rgba(226,179,58,0) 50%), linear-gradient(150deg, ${C.cancha}, ${C.oscuro} 70%)`,
    },
    h(
      'div',
      { flex: 1, flexDirection: 'column' },
      texto(titular(28, { color: C.oro, letterSpacing: 3, fontWeight: 600 }), `${d.torneo.nombre} ${d.torneo.temporada}`),
      texto(titular(104, { marginTop: 8 }), titulo),
      texto({ fontSize: 30, color: C.tenue, marginTop: 12, lineHeight: 1.25 }, subtitulo),
      h('div', { width: 120, height: 6, background: C.oro, borderRadius: 3, marginTop: 28, marginBottom: 28 }),
      h(
        'div',
        { gap: 44 },
        cifras.map(([v, t]) => h('div', { flexDirection: 'column' }, texto(titular(64, { color: C.oro }), v), texto({ fontSize: 22, color: C.tenue, marginTop: 4 }, t))),
      ),
    ),
    img(await dataUri('/logo-oficial.jpg', 340, 'cover'), 340, { borderRadius: 340, border: `6px solid ${C.oro}` }),
  );
}

// ── Piezas reutilizables ──────────────────────────────────────────────────────
const dec = new Intl.NumberFormat('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const panel = (extra: Estilo = {}): Estilo => ({ background: C.panel, border: `2px solid ${C.linea}`, borderRadius: 20, ...extra });

type Partido = Datos['partidos'][number];
const diaMes = new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
/** "Vie 13 nov" */
const fechaCorta = (f: Date) => cap(diaMes.format(f).replace(/\./g, '').replace(',', ''));
const nombreSede = (d: Datos, p: Partido) => (p.sede_id ? d.por.sedes.get(p.sede_id)?.nombre : undefined);
const fueJugado = (p: Partido) => p.goles_local != null && p.goles_visitante != null && p.estado !== 'programado';
const ordenHora = (a: Partido, b: Partido) => +a.fecha - +b.fecha || (a.hora ?? '').localeCompare(b.hora ?? '');

/** Tarjeta de un partido: equipos y marcador arriba; fecha, hora, sede y grupo abajo. */
async function tarjetaPartido(d: Datos, p: Partido, alto: number, conFecha: boolean): Promise<Nodo> {
  const local = d.por.equipos.get(p.local_id)!;
  const visita = d.por.equipos.get(p.visitante_id)!;
  const jugado = fueJugado(p);
  const logo = Math.min(58, alto - 50);
  const nombreEq = (e: Equipo, lado: 'izq' | 'der') =>
    texto(titular(alto < 100 ? 25 : 28, { textTransform: 'none', fontWeight: 600, flex: 1, lineHeight: 1.05, justifyContent: lado === 'izq' ? 'flex-end' : 'flex-start', textAlign: lado === 'izq' ? 'right' : 'left' }), e.nombre);
  const cuando = [conFecha && fechaCorta(p.fecha), p.hora && `${p.hora} h`].filter(Boolean).join(' · ');
  const sede = nombreSede(d, p);
  return h(
    'div',
    { ...panel({ padding: '6px 20px 8px' }), flexDirection: 'column', height: alto, justifyContent: 'center' },
    h(
      'div',
      { alignItems: 'center', gap: 16, flex: 1, minHeight: 0 },
      nombreEq(local, 'izq'),
      await escudo(local, logo),
      texto(titular(jugado ? 44 : 34, { color: jugado ? C.oro : C.blanco, width: 110, justifyContent: 'center' }), jugado ? `${p.goles_local}–${p.goles_visitante}` : 'VS'),
      await escudo(visita, logo),
      nombreEq(visita, 'der'),
    ),
    h(
      'div',
      { alignItems: 'center', justifyContent: 'center', gap: 12, fontSize: 20, color: C.tenue, whiteSpace: 'nowrap' },
      cuando ? texto({ color: C.oro, fontWeight: 600 }, cuando) : null,
      sede ? texto({ ...unaLinea, maxWidth: 560, color: C.blanco }, sede) : null,
      p.grupo ? texto({}, `Grupo ${p.grupo}`) : null,
    ),
  );
}

const ordenGrupo = (d: Datos, g: string) =>
  d.equipos.filter((e) => e.grupo === g).sort((a, b) => (a.posicion ?? 99) - (b.posicion ?? 99));

async function filaJugador(d: Datos, j: Jugador, i: number, dato: string, sufijo: string, alto: number) {
  const e = d.por.equipos.get(j.equipo_id)!;
  const fotoSize = alto - 24;
  return h(
    'div',
    { ...panel({ padding: '12px 24px 12px 16px' }), alignItems: 'center', gap: 22, height: alto },
    texto(titular(44, { color: 'rgba(255,255,255,0.35)', width: 34 }), i + 1),
    await foto(j, fotoSize, i === 0 ? C.oroClaro : C.oro),
    h(
      'div',
      { flexDirection: 'column', flex: 1, minWidth: 0 },
      texto(titular(i === 0 ? 46 : 40, { ...unaLinea, textTransform: 'none' }), j.nombre),
      h('div', { alignItems: 'center', gap: 10, marginTop: 8 }, await escudo(e, 32), texto({ fontSize: 24, color: C.tenue, ...unaLinea }, [e.nombre, j.posicion].filter(Boolean).join(' · '))),
    ),
    h('div', { flexDirection: 'column', alignItems: 'center' }, texto(titular(i === 0 ? 92 : 76, { color: C.oro }), dato), texto(titular(22, { color: C.tenue, fontWeight: 600 }), sufijo)),
  );
}

// ── Catálogo de imágenes ─────────────────────────────────────────────────────
export interface ImagenCompartir {
  id: string;
  seccion: string;
  titulo: string;
  formato: Formato;
  /** Texto sugerido para la publicación. */
  texto: string;
  /** Página del sitio a la que corresponde. */
  pagina: string;
  dibujar: () => Promise<Nodo>;
}

export async function imagenesCompartir(): Promise<ImagenCompartir[]> {
  const d = await datos();
  const t = d.torneo;
  const sitio = `https://${dominio()}`;
  const hashtags = '#SupercopaNicolasRomero #FutbolAmateur #NicolasRomero';
  const s = d.plantillas;
  const c = d.competencia;
  const grupos = t.categorias.flatMap((x) => x.grupos).filter((g) => d.equipos.some((e) => e.grupo === g));
  const lista: ImagenCompartir[] = [];

  // Grupos
  if (grupos.length) {
    lista.push({
      id: 'grupos',
      seccion: 'Grupos',
      titulo: 'Todos los grupos',
      formato: 'post',
      pagina: '/grupos/',
      texto: `🏆 ¡Así quedaron los grupos de la ${t.nombre} ${t.temporada}! ${d.equipos.length} equipos en ${grupos.length} grupos. ¿Quién se lleva la copa? ⚽\n\n👉 ${sitio}/grupos/\n\n${hashtags}`,
      dibujar: async () =>
        marcoPost(
          d,
          'Grupos',
          `${d.equipos.length} equipos · ${grupos.length} grupos`,
          h(
            'div',
            { flexWrap: 'wrap', gap: 18, alignContent: 'flex-start' },
            await Promise.all(
              grupos.map(async (g) =>
                h(
                  'div',
                  { ...panel({ padding: '10px 18px' }), flexDirection: 'column', width: 467, gap: 4 },
                  texto(titular(30, { color: C.oro, letterSpacing: 2 }), `Grupo ${g}`),
                  await Promise.all(
                    ordenGrupo(d, g).map(async (e) =>
                      h('div', { alignItems: 'center', gap: 14, height: 52 }, await escudo(e, 48), texto(titular(28, { textTransform: 'none', fontWeight: 600, ...unaLinea, flex: 1 }), e.nombre)),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
    });
  }

  // Posiciones: todas y por grupo
  if (d.posiciones.length) {
    const col = (v: string | number, ancho: number, estilo: Estilo = {}) => texto({ width: ancho, justifyContent: 'center', fontSize: 24, ...estilo }, v);
    lista.push({
      id: 'posiciones',
      seccion: 'Posiciones',
      titulo: 'Todos los grupos',
      formato: 'post',
      pagina: '/posiciones/',
      texto: `📊 Tabla de posiciones de la ${t.nombre}${d.ultimaFecha ? ` después de la fecha del ${fechaSinAnio(d.ultimaFecha)}` : ''}. Avanzan los ${t.clasifican} primeros de la tabla general.\n\n👉 ${sitio}/posiciones/\n\n${hashtags}`,
      dibujar: async () =>
        marcoPost(
          d,
          'Posiciones',
          d.ultimaFecha ? `Actualizada al ${fechaSinAnio(d.ultimaFecha)}` : 'Antes de la primera jornada',
          h(
            'div',
            { flexWrap: 'wrap', gap: 18, alignContent: 'flex-start' },
            await Promise.all(
              d.posiciones.map(async (tabla) =>
                h(
                  'div',
                  { ...panel({ padding: '12px 16px' }), flexDirection: 'column', width: 467 },
                  h('div', { alignItems: 'center', marginBottom: 4 }, texto(titular(28, { color: C.oro, letterSpacing: 2, flex: 1 }), `Grupo ${tabla.grupo}`), col('PJ', 50, { color: C.tenue, fontSize: 18 }), col('DIF', 54, { color: C.tenue, fontSize: 18 }), col('PTS', 56, { color: C.tenue, fontSize: 18 })),
                  await Promise.all(
                    tabla.filas.map(async (f, i) => {
                      const e = d.por.equipos.get(f.equipo_id)!;
                      const clasifica = d.clasificados.has(f.equipo_id);
                      return h(
                        'div',
                        { alignItems: 'center', gap: 10, height: 52, borderTop: `1px solid ${C.linea}` },
                        h('div', { width: 5, height: 30, borderRadius: 3, background: clasifica ? C.oro : 'transparent' }),
                        await escudo(e, 38),
                        texto(titular(25, { textTransform: 'none', fontWeight: 600, flex: 1, ...unaLinea }), e.nombre),
                        col(f.pj, 50),
                        col(f.dif > 0 ? `+${f.dif}` : f.dif, 54),
                        col(f.pts, 56, { ...titular(32, { color: C.oro }), display: 'flex', justifyContent: 'center' }),
                      );
                    }),
                  ),
                ),
              ),
            ),
          ),
        ),
    });

    // Tabla general: los equipos de todos los grupos en una sola tabla.
    const top = d.general.slice(0, 5).map((f, i) => `${i + 1}. ${d.por.equipos.get(f.equipo_id)!.nombre} (${f.pts} pts)`);
    lista.push({
      id: 'tabla-general',
      seccion: 'Posiciones',
      titulo: 'Tabla general',
      formato: 'post',
      pagina: '/posiciones/#general',
      texto: `📊 Tabla general de la ${t.nombre}${d.ultimaFecha ? ` al ${fechaSinAnio(d.ultimaFecha)}` : ''}: los ${d.general.length} equipos en una sola tabla.\n\n🔝 ${top.join('\n')}\n\n👉 ${sitio}/posiciones/#general\n\n${hashtags}`,
      dibujar: async () => {
        // ~930 px para encabezado + filas: la altura de fila se ajusta al número de equipos.
        const alto = Math.min(56, Math.floor(930 / (d.general.length + 1)));
        const fs = Math.min(26, Math.round(alto * 0.58));
        const cols: [string, number][] = [['GPO', 64], ['PJ', 50], ['G', 46], ['E', 46], ['P', 46], ['DIF', 62], ['PTS', 66]];
        return marcoPost(
          d,
          'Tabla general',
          d.ultimaFecha ? `Actualizada al ${fechaSinAnio(d.ultimaFecha)}` : 'Antes de la primera jornada',
          h(
            'div',
            { ...panel({ padding: '0 18px' }), flexDirection: 'column' },
            h(
              'div',
              { alignItems: 'center', height: alto, gap: 10, color: C.tenue },
              texto({ width: 40, fontSize: 18, justifyContent: 'center' }, '#'),
              texto({ flex: 1, fontSize: 18, paddingLeft: Math.round(alto * 0.7) + 15 }, 'EQUIPO'),
              cols.map(([x, w]) => col(x, w, { fontSize: 18 })),
            ),
            await Promise.all(
              d.general.map(async (f, i) => {
                const e = d.por.equipos.get(f.equipo_id)!;
                const clasifica = i < t.clasifican;
                return h(
                  'div',
                  { alignItems: 'center', gap: 10, height: alto, borderTop: `1px solid ${C.linea}` },
                  texto(titular(fs + 2, { width: 40, justifyContent: 'center', color: i < 3 ? C.oro : C.tenue }), i + 1),
                  await escudo(e, Math.round(alto * 0.7)),
                  texto(titular(fs, { textTransform: 'none', fontWeight: 600, flex: 1, ...unaLinea }), e.nombre),
                  h(
                    'div',
                    { width: 64, justifyContent: 'center' },
                    texto(
                      titular(fs - 4, { padding: '1px 6px', borderRadius: 6, background: clasifica ? C.oro : 'transparent', color: clasifica ? C.oscuro : C.tenue }),
                      `${f.grupo}${f.lugarGrupo}`,
                    ),
                  ),
                  col(f.pj, 50, { fontSize: fs - 2 }),
                  col(f.g, 46, { fontSize: fs - 2 }),
                  col(f.e, 46, { fontSize: fs - 2 }),
                  col(f.p, 46, { fontSize: fs - 2 }),
                  col(f.dif > 0 ? `+${f.dif}` : f.dif, 62, { fontSize: fs - 2 }),
                  col(f.pts, 66, { ...titular(fs + 6, { color: C.oro }), display: 'flex', justifyContent: 'center' }),
                );
              }),
            ),
          ),
        );
      },
    });

    for (const tabla of d.posiciones) {
      const partidosGrupo = d.partidos.filter((p) => p.fase === 'grupos' && p.grupo === tabla.grupo);
      lista.push({
        id: `posiciones-grupo-${tabla.grupo.toLowerCase()}`,
        seccion: 'Posiciones',
        titulo: `Grupo ${tabla.grupo}`,
        formato: 'post',
        pagina: '/posiciones/',
        texto: `📊 Así va el Grupo ${tabla.grupo} de la ${t.nombre}: ${tabla.filas.map((f, i) => `${i + 1}. ${d.por.equipos.get(f.equipo_id)!.nombre} (${f.pts} pts)`).join(', ')}.\n\n👉 ${sitio}/posiciones/\n\n${hashtags}`,
        dibujar: async () =>
          marcoPost(
            d,
            `Grupo ${tabla.grupo}`,
            'Tabla de posiciones',
            h(
              'div',
              { flexDirection: 'column', gap: 26 },
              h(
                'div',
                { ...panel({ padding: '8px 20px 12px' }), flexDirection: 'column' },
                h('div', { alignItems: 'center', height: 44, color: C.tenue }, texto({ flex: 1, fontSize: 20 }, 'EQUIPO'), ['PJ', 'G', 'E', 'P', 'GF', 'GC', 'DIF'].map((x) => col(x, 52, { fontSize: 20 })), col('PTS', 70, { fontSize: 20 })),
                await Promise.all(
                  tabla.filas.map(async (f, i) => {
                    const e = d.por.equipos.get(f.equipo_id)!;
                    return h(
                      'div',
                      { alignItems: 'center', height: 104, borderTop: `1px solid ${C.linea}`, gap: 14 },
                      h('div', { width: 6, height: 60, borderRadius: 3, background: d.clasificados.has(f.equipo_id) ? C.oro : 'transparent' }),
                      await escudo(e, 72),
                      texto(titular(32, { textTransform: 'none', fontWeight: 600, flex: 1 }), e.nombre),
                      [f.pj, f.g, f.e, f.p, f.gf, f.gc, f.dif > 0 ? `+${f.dif}` : f.dif].map((x) => col(x, 52, { fontSize: 28 })),
                      col(f.pts, 70, { ...titular(46, { color: C.oro }), display: 'flex', justifyContent: 'center' }),
                    );
                  }),
                ),
              ),
              partidosGrupo.length
                ? h(
                    'div',
                    { flexDirection: 'column', gap: 10 },
                    texto(titular(28, { color: C.oro, letterSpacing: 2 }), 'Partidos del grupo'),
                    partidosGrupo.map((p) => {
                      const jugado = p.goles_local != null && p.goles_visitante != null && p.estado !== 'programado';
                      return h(
                        'div',
                        { ...panel({ padding: '0 20px', borderRadius: 14 }), alignItems: 'center', height: 84, gap: 16 },
                        h(
                          'div',
                          { flexDirection: 'column', width: 250, whiteSpace: 'nowrap' },
                          texto({ fontSize: 21, color: C.oro, fontWeight: 600 }, [fechaCorta(p.fecha), p.hora].filter(Boolean).join(' · ')),
                          nombreSede(d, p) ? texto({ fontSize: 19, color: C.tenue, marginTop: 2, ...unaLinea }, nombreSede(d, p)!) : null,
                        ),
                        texto(titular(26, { textTransform: 'none', fontWeight: 600, flex: 1, justifyContent: 'flex-end', ...unaLinea }), d.por.equipos.get(p.local_id)!.nombre),
                        texto(titular(30, { color: jugado ? C.oro : C.tenue, width: 96, justifyContent: 'center' }), jugado ? `${p.goles_local} – ${p.goles_visitante}` : 'vs'),
                        texto(titular(26, { textTransform: 'none', fontWeight: 600, flex: 1, ...unaLinea }), d.por.equipos.get(p.visitante_id)!.nombre),
                      );
                    }),
                  )
                : null,
            ),
          ),
      });
    }
  }

  // Partidos: una línea por partido para el texto sugerido, con sedes y su ubicación.
  const lineaPartido = (p: Partido, conFecha: boolean) => {
    const l = d.por.equipos.get(p.local_id)!.nombre;
    const v = d.por.equipos.get(p.visitante_id)!.nombre;
    const marcador = fueJugado(p) ? `${l} ${p.goles_local}-${p.goles_visitante} ${v}` : `${l} vs ${v}`;
    const sede = nombreSede(d, p);
    return [conFecha && fechaCorta(p.fecha), p.hora, marcador, sede && `📍 ${sede}`].filter(Boolean).join(' · ');
  };
  const ubicaciones = (ps: Partido[]) =>
    [...new Set(ps.map((p) => p.sede_id).filter(Boolean))]
      .map((id) => d.por.sedes.get(id!)!)
      .map((x) => `📍 ${x.nombre}: ${x.maps_url}`)
      .join('\n');
  const altoTarjeta = (n: number) => Math.min(130, Math.floor((930 - 12 * (n - 1)) / n));

  // Jornadas
  const jornadas = Map.groupBy(d.partidos, (p) => (p.fase === 'grupos' ? `jornada-${p.jornada ?? 0}` : p.fase));
  for (const [clave, sinOrden] of jornadas) {
    const ps = sinOrden.toSorted(ordenHora);
    const nombre = ps[0].fase === 'grupos' ? `Jornada ${ps[0].jornada ?? ''}`.trim() : NOMBRE_FASE[ps[0].fase];
    const fechas = [...new Set(ps.map((p) => fechaSinAnio(p.fecha)))];
    const variosDias = fechas.length > 1;
    const conResultado = ps.every(fueJugado);
    lista.push({
      id: clave,
      seccion: 'Jornadas',
      titulo: `${nombre}${conResultado ? ' · resultados' : ''}`,
      formato: 'post',
      pagina: conResultado ? '/resultados/' : '/calendario/',
      texto: conResultado
        ? `⚽ Resultados de la ${nombre} de la ${t.nombre}:\n${ps.map((p) => lineaPartido(p, false)).join('\n')}\n\n👉 ${sitio}/resultados/\n\n${hashtags}`
        : `🗓️ ${nombre} de la ${t.nombre}: ${cap(fechas.join(' y '))}. ¡Ven a apoyar a tu equipo!\n\n${ps.map((p) => lineaPartido(p, variosDias)).join('\n')}\n\n${ubicaciones(ps)}\n\n👉 ${sitio}/calendario/\n\n${hashtags}`,
      dibujar: async () =>
        marcoPost(
          d,
          nombre,
          variosDias ? `${fechaCorta(ps[0].fecha)} al ${fechaCorta(ps.at(-1)!.fecha)}` : cap(fechas[0]),
          h('div', { flexDirection: 'column', gap: 12 }, await Promise.all(ps.map((p) => tarjetaPartido(d, p, altoTarjeta(ps.length), variosDias)))),
        ),
    });
  }

  // Partidos por día (rol del día con hora y sede)
  for (const [dia, sinOrden] of Map.groupBy(d.partidos, (p) => p.fecha.toISOString().slice(0, 10))) {
    const ps = sinOrden.toSorted(ordenHora);
    const titulo = cap(fechaSinAnio(ps[0].fecha));
    const sedes = [...new Set(ps.map((p) => nombreSede(d, p)).filter(Boolean))];
    const conResultado = ps.every(fueJugado);
    lista.push({
      id: `dia-${dia}`,
      seccion: 'Partidos por día',
      titulo: `${titulo}${conResultado ? ' · resultados' : ''}`,
      formato: 'post',
      pagina: conResultado ? '/resultados/' : '/calendario/',
      texto: conResultado
        ? `⚽ Resultados del ${titulo.toLowerCase()} en la ${t.nombre}:\n\n${ps.map((p) => lineaPartido(p, false)).join('\n')}\n\n👉 ${sitio}/resultados/\n\n${hashtags}`
        : `🗓️ ${titulo}: ${ps.length === 1 ? 'se juega 1 partido' : `se juegan ${ps.length} partidos`} de la ${t.nombre}. ¡Ven a apoyar a tu equipo!\n\n${ps.map((p) => lineaPartido(p, false)).join('\n')}\n\n${ubicaciones(ps)}\n\n👉 ${sitio}/calendario/\n\n${hashtags}`,
      dibujar: async () =>
        marcoPost(
          d,
          titulo.replace(/,.*/, ''),
          `${titulo.replace(/^[^,]*,\s*/, '')} · ${ps.length} ${ps.length === 1 ? 'partido' : 'partidos'}${sedes.length ? ` · ${sedes.length} ${sedes.length === 1 ? 'sede' : 'sedes'}` : ''}`,
          h('div', { flexDirection: 'column', gap: 12 }, await Promise.all(ps.map((p) => tarjetaPartido(d, p, altoTarjeta(ps.length), false)))),
        ),
    });
  }

  // Partidos: una imagen por partido. Antes del partido anuncia la transmisión en vivo
  // (campo `transmision` en partidos.yaml); al tener resultado muestra el marcador final.
  for (const p of d.partidos.toSorted(ordenHora)) {
    const local = d.por.equipos.get(p.local_id)!;
    const visita = d.por.equipos.get(p.visitante_id)!;
    const jugado = fueJugado(p);
    const medio = p.transmision ? d.por.medios.get(p.transmision) : undefined;
    const enVivo = medio && p.estado === 'programado' ? medio : undefined;
    const sede = nombreSede(d, p);
    const etapa = p.fase === 'grupos' ? `Jornada ${p.jornada ?? ''}`.trim() : NOMBRE_FASE[p.fase];
    const penales = p.penales_local != null && p.penales_visitante != null ? `Penales ${p.penales_local}–${p.penales_visitante}` : undefined;
    const vs = `${local.nombre} vs ${visita.nombre}`;
    // Goleadores de cada lado: "Nombre (3', 9')"; un autogol sale con el equipo al que le cuenta: "Nombre (a.g. 88')".
    const equipoDe = new Map([...d.por.jugadores.values()].map((j) => [j.id, j.equipo_id]));
    const goleadoresDe = (equipoId: string) =>
      [...Map.groupBy(p.goles.filter((g) => equipoDelGol(g, p, equipoDe) === equipoId), (g) => `${g.jugador_id}|${g.autogol ? 'ag' : ''}`)].map(([clave, gs]) => {
        const minutos = gs.filter((g) => g.minuto != null).map((g) => `${g.minuto}'`).join(', ');
        const nota = [gs[0].autogol && 'a.g.', minutos].filter(Boolean).join(' ');
        return `${d.por.jugadores.get(clave.split('|')[0])!.nombre}${nota ? ` (${nota})` : ''}`;
      });
    const golesL = goleadoresDe(local.id);
    const golesV = goleadoresDe(visita.id);
    const cuando = [cap(fechaSinAnio(p.fecha)), p.hora && `${p.hora} h`].filter(Boolean).join(' · ');
    const sitioMedio = medio?.facebook ?? medio?.youtube ?? medio?.sitio_web;

    const textoPost = jugado
      ? [
          `⚽ FINAL | ${local.nombre} ${p.goles_local}-${p.goles_visitante} ${visita.nombre}${penales ? ` (${penales.toLowerCase()})` : ''}`,
          `${etapa}${p.grupo ? ` · Grupo ${p.grupo}` : ''} de la ${t.nombre}.`,
          golesL.length && `\n🥅 ${local.nombre}: ${golesL.join(', ')}`,
          golesV.length && `🥅 ${visita.nombre}: ${golesV.join(', ')}`,
          medio && `\n📺 Transmisión: ${medio.nombre}${sitioMedio ? ` ${sitioMedio}` : ''}`,
          `\n👉 ${sitio}/partidos/${p.id}/\n\n${hashtags}`,
        ]
      : [
          enVivo ? `🔴 EN VIVO por ${enVivo.nombre}: ${vs}` : `⚽ ${vs}`,
          `${etapa}${p.grupo ? ` · Grupo ${p.grupo}` : ''} de la ${t.nombre}.`,
          `\n🗓️ ${cuando}`,
          sede && `📍 ${sede}`,
          enVivo && sitioMedio && `📺 Síguelo en vivo: ${sitioMedio}`,
          `\n👉 ${sitio}/partidos/${p.id}/\n\n${hashtags}`,
        ];

    const columnaEquipo = async (e: Equipo) =>
      h(
        'div',
        { flex: 1, flexDirection: 'column', alignItems: 'center', gap: 22, minWidth: 0 },
        await escudo(e, 250, 0.7),
        texto(titular(e.nombre.length > 22 ? 40 : 48, { textTransform: 'none', textAlign: 'center', justifyContent: 'center', lineHeight: 1.05, maxWidth: 340 }), e.nombre),
      );
    const centro = jugado
      ? h(
          'div',
          { flexDirection: 'column', alignItems: 'center', width: 260, flexShrink: 0, paddingTop: 50 },
          texto(titular(30, { color: C.tenue, letterSpacing: 4 }), p.estado === 'default' ? 'Por default' : 'Final'),
          texto(titular(150, { color: C.oro, lineHeight: 1 }), `${p.goles_local}–${p.goles_visitante}`),
          penales ? texto(titular(28, { color: C.blanco, fontWeight: 600 }), penales) : null,
        )
      : h(
          'div',
          { flexDirection: 'column', alignItems: 'center', width: 200, flexShrink: 0, paddingTop: 70 },
          texto(titular(120, { color: p.estado === 'suspendido' ? C.tenue : C.oro, lineHeight: 1 }), 'VS'),
          p.estado === 'suspendido' ? texto(titular(30, { color: C.tenue, letterSpacing: 3 }), 'Suspendido') : null,
        );
    const datosPartido = h(
      'div',
      { ...panel({ padding: '20px 28px' }), flexDirection: 'column', alignItems: 'center', gap: 8 },
      texto(titular(40, { color: C.oro, textTransform: 'none' }), cuando),
      sede ? texto({ fontSize: 28, ...unaLinea, maxWidth: 880 }, sede) : null,
    );
    const listaGoles = (gs: string[], lado: 'izq' | 'der') =>
      h(
        'div',
        { flex: 1, flexDirection: 'column', gap: 6, alignItems: lado === 'izq' ? 'flex-start' : 'flex-end', minWidth: 0 },
        gs.slice(0, 6).map((g) =>
          h(
            'div',
            { alignItems: 'flex-start', gap: 12, flexDirection: lado === 'izq' ? 'row' : 'row-reverse' },
            h('div', { width: 12, height: 12, borderRadius: 12, background: C.oro, marginTop: 11, flexShrink: 0 }),
            texto({ fontSize: 26, textAlign: lado === 'izq' ? 'left' : 'right', lineHeight: 1.2 }, g),
          ),
        ),
        gs.length > 6 ? texto({ fontSize: 22, color: C.tenue }, `y ${gs.length - 6} más`) : null,
      );
    const pie = async () => {
      if (jugado && (golesL.length || golesV.length))
        return h(
          'div',
          { ...panel({ padding: '20px 28px' }), flexDirection: 'column', gap: 12 },
          texto(titular(28, { color: C.oro, letterSpacing: 3 }), 'Goles'),
          h('div', { gap: 32 }, listaGoles(golesL, 'izq'), listaGoles(golesV, 'der')),
        );
      if (!enVivo) return null;
      return h(
        'div',
        { ...panel({ padding: '22px 30px', border: '3px solid #dc2626' }), alignItems: 'center', gap: 28 },
        enVivo.logo
          ? img(await dataUri(enVivo.logo, 130, 'contain'), 130, { borderRadius: 20, background: C.blanco })
          : h('div', { width: 130, height: 130, borderRadius: 20, background: enVivo.color, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }, texto(titular(52), iniciales(enVivo.nombre))),
        h(
          'div',
          { flexDirection: 'column', flex: 1, minWidth: 0 },
          h(
            'div',
            { alignItems: 'center', gap: 14 },
            h('div', { width: 26, height: 26, borderRadius: 26, background: '#dc2626' }),
            texto(titular(46, { color: '#f87171', letterSpacing: 3 }), 'En vivo'),
          ),
          texto({ fontSize: 30, color: C.tenue, marginTop: 6 }, 'Transmisión por'),
          texto(titular(enVivo.nombre.length > 24 ? 40 : 50, { textTransform: 'none', lineHeight: 1.05 }), enVivo.nombre),
        ),
      );
    };

    lista.push({
      id: `partido-${p.id}`,
      seccion: 'Partidos',
      titulo: `${vs}${jugado ? ` · ${p.goles_local}-${p.goles_visitante}` : enVivo ? ` · en vivo por ${enVivo.nombre}` : ''}`,
      formato: 'post',
      pagina: `/partidos/${p.id}/`,
      texto: textoPost.filter(Boolean).join('\n'),
      dibujar: async () =>
        marcoPost(
          d,
          jugado ? 'Resultado' : enVivo ? 'Partido en vivo' : etapa,
          [jugado || enVivo ? etapa : null, p.grupo && `Grupo ${p.grupo}`, p.fase === 'grupos' ? null : NOMBRE_FASE[p.fase]]
            .filter((x, i, a) => x && a.indexOf(x) === i)
            .join(' · '),
          h(
            'div',
            { flexDirection: 'column', gap: 30, flex: 1, justifyContent: 'center' },
            h('div', { alignItems: 'flex-start', gap: 12 }, await columnaEquipo(local), centro, await columnaEquipo(visita)),
            datosPartido,
            await pie(),
          ),
        ),
    });
  }

  // Equipos: ficha con plantilla y lo que llevan en la cancha
  for (const e of d.equipos) {
    const st = d.estadisticasEquipo.get(e.id)!;
    if (!st.jugadores) continue;
    const rank = s.porEquipo.findIndex((x) => x.equipo_id === e.id) + 1;
    const rival = (p: Partido) => d.por.equipos.get(p.local_id === e.id ? p.visitante_id : p.local_id)!.nombre;
    const lineas = [
      `👥 ${st.jugadores} jugadores · edad promedio ${st.promedioEdad == null ? '—' : dec.format(st.promedioEdad)} años`,
      st.masJoven && `🌟 Más joven: ${st.masJoven.nombre} (${st.masJoven.edad})`,
      st.masGrande && `🎖️ Más experimentado: ${st.masGrande.nombre} (${st.masGrande.edad})`,
      st.pj > 0 && `⚽ ${st.pj} PJ · ${st.g}G ${st.e}E ${st.p}P · goles ${st.gf}:${st.gc}`,
      st.goleadores[0] && `🥅 Goleador: ${d.por.jugadores.get(st.goleadores[0].jugador_id)!.nombre} (${st.goleadores[0].goles})`,
      st.proximo && `🗓️ Próximo: vs ${rival(st.proximo)} · ${fechaCorta(st.proximo.fecha)}${st.proximo.hora ? ` ${st.proximo.hora}` : ''}${nombreSede(d, st.proximo) ? ` · 📍 ${nombreSede(d, st.proximo)}` : ''}`,
    ].filter(Boolean);
    const cifra = (v: string, l: string, sub?: string) =>
      h(
        'div',
        { ...panel({ padding: '18px 12px' }), flex: 1, flexDirection: 'column', alignItems: 'center', minWidth: 0 },
        texto(titular(64, { color: C.oro }), v),
        texto({ fontSize: 21, color: C.tenue, marginTop: 4 }, l),
        sub ? texto({ fontSize: 19, marginTop: 6, maxWidth: 210, textAlign: 'center', justifyContent: 'center', lineHeight: 1.15 }, sub) : null,
      );
    const maxPos = Math.max(1, ...st.porPosicion.map((x) => x.jugadores));
    lista.push({
      id: `equipo-${e.id}`,
      seccion: 'Equipos',
      titulo: e.nombre,
      formato: 'post',
      pagina: `/equipos/${e.id}/`,
      texto: `🛡️ ${e.nombre}${e.grupo ? `, del Grupo ${e.grupo},` : ''} en la ${t.nombre}:\n\n${lineas.join('\n')}\n\n👉 ${sitio}/equipos/${e.id}/\n\n${hashtags}`,
      dibujar: async () =>
        marcoPost(
          d,
          e.grupo ? `Grupo ${e.grupo}` : 'Equipo',
          'Ficha del equipo',
          h(
            'div',
            { flexDirection: 'column', gap: 22, flex: 1 },
            h(
              'div',
              { alignItems: 'center', gap: 32, height: 190 },
              await escudo(e, 180),
              h(
                'div',
                { flexDirection: 'column', flex: 1 },
                texto(titular(e.nombre.length > 18 ? 62 : 76, { textTransform: 'none', lineHeight: 1 }), e.nombre),
                texto({ fontSize: 26, color: C.tenue, marginTop: 10 }, rank ? `Plantel ${rank}.º más joven de ${s.porEquipo.length}` : `${st.jugadores} jugadores`),
              ),
            ),
            h(
              'div',
              { gap: 14 },
              cifra(String(st.jugadores), 'jugadores'),
              cifra(st.promedioEdad == null ? '—' : dec.format(st.promedioEdad), 'edad promedio'),
              cifra(st.masJoven ? String(st.masJoven.edad) : '—', 'el más joven', st.masJoven?.nombre),
              cifra(st.masGrande ? String(st.masGrande.edad) : '—', 'el más grande', st.masGrande?.nombre),
            ),
            h(
              'div',
              { ...panel({ padding: '18px 26px' }), flexDirection: 'column', gap: 10 },
              texto(titular(26, { color: C.oro, letterSpacing: 2 }), 'Plantilla por posición'),
              st.porPosicion.map((x) =>
                h(
                  'div',
                  { alignItems: 'center', gap: 18, height: 34 },
                  texto({ width: 150, fontSize: 24 }, x.posicion),
                  h('div', { flex: 1, height: 16, borderRadius: 8, background: C.linea }, h('div', { width: `${(x.jugadores / maxPos) * 100}%`, height: 16, borderRadius: 8, background: C.oro })),
                  texto(titular(30, { width: 44, justifyContent: 'flex-end' }), x.jugadores),
                ),
              ),
            ),
            st.pj > 0
              ? h(
                  'div',
                  { ...panel({ padding: '18px 26px' }), alignItems: 'center', gap: 22 },
                  [['PJ', st.pj], ['G', st.g], ['E', st.e], ['P', st.p], ['GF', st.gf], ['GC', st.gc]].map(([l, v]) =>
                    h('div', { flexDirection: 'column', alignItems: 'center', width: 64 }, texto(titular(44, { color: C.oro }), v), texto({ fontSize: 20, color: C.tenue }, l)),
                  ),
                  h(
                    'div',
                    { flex: 1, justifyContent: 'flex-end', gap: 8 },
                    st.racha.map((r) =>
                      h('div', { width: 44, height: 44, borderRadius: 44, alignItems: 'center', justifyContent: 'center', background: r === 'G' ? '#15803d' : r === 'P' ? '#b91c1c' : '#78716c' }, texto(titular(24), r)),
                    ),
                  ),
                )
              : null,
            st.proximo
              ? h(
                  'div',
                  { flexDirection: 'column', gap: 10 },
                  texto(titular(26, { color: C.oro, letterSpacing: 2 }), st.pj ? 'Próximo partido' : 'Su debut'),
                  await tarjetaPartido(d, st.proximo, 120, true),
                )
              : null,
          ),
        ),
    });
  }

  // Goleadores
  if (d.goleadores.length) {
    const top = d.goleadores.slice(0, 8);
    lista.push({
      id: 'goleadores',
      seccion: 'Goleadores',
      titulo: 'Tabla de goleo',
      formato: 'post',
      pagina: '/goleadores/',
      texto: `⚽🔥 Tabla de goleo de la ${t.nombre}. ${d.por.jugadores.get(top[0].jugador_id)!.nombre} manda con ${top[0].goles} goles.\n\n👉 ${sitio}/goleadores/\n\n${hashtags}`,
      dibujar: async () =>
        marcoPost(
          d,
          'Goleadores',
          d.ultimaFecha ? `Actualizada al ${fechaSinAnio(d.ultimaFecha)}` : undefined,
          h('div', { flexDirection: 'column', gap: 12 }, await Promise.all(top.map((g, i) => filaJugador(d, d.por.jugadores.get(g.jugador_id)!, i, String(g.goles), g.goles === 1 ? 'gol' : 'goles', 112)))),
        ),
    });
  }

  // Estadísticas de jugadores
  if (s.conEdad) {
    const masJoven = s.masJovenes[0];
    const masGrande = s.veteranos[0];
    const tarjetaRecord = async (titulo: string, j: Jugador & { edad: number }, fondo: string, tinta: string) =>
      h(
        'div',
        { flex: 1, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', borderRadius: 24, padding: '28px 20px', background: fondo, color: tinta },
        texto(titular(28, { letterSpacing: 2, fontWeight: 600 }), titulo),
        h('div', { marginTop: 18 }, await foto(j, 200, tinta === C.oscuro ? C.oscuro : C.oro)),
        texto(titular(40, { marginTop: 18, textTransform: 'none', textAlign: 'center', justifyContent: 'center' }), j.nombre),
        texto({ fontSize: 22, marginTop: 6, opacity: 0.8, textAlign: 'center' }, d.por.equipos.get(j.equipo_id)!.nombre),
        h('div', { alignItems: 'flex-end', gap: 8, marginTop: 14 }, texto(titular(110), j.edad), texto(titular(32, { marginBottom: 12 }), 'años')),
      );

    lista.push({
      id: 'estadisticas-resumen',
      seccion: 'Estadísticas',
      titulo: 'El torneo en números',
      formato: 'post',
      pagina: '/estadisticas/',
      texto: `🔢 La ${t.nombre} en números: ${s.total} jugadores, ${d.equipos.length} equipos y una edad promedio de ${dec.format(s.promedioEdad!)} años. El más joven tiene ${masJoven.edad} y el más experimentado ${masGrande.edad}. 💪\n\n👉 ${sitio}/estadisticas/\n\n${hashtags}`,
      dibujar: async () =>
        marcoPost(
          d,
          'En números',
          'Las plantillas de la Supercopa',
          h(
            'div',
            { flexDirection: 'column', gap: 24, flex: 1 },
            h(
              'div',
              { gap: 18 },
              [
                [String(s.total), 'jugadores'],
                [String(d.equipos.length), 'equipos'],
                [dec.format(s.promedioEdad!), 'edad promedio'],
                [String(s.menoresDeEdad), 'menores de 18'],
              ].map(([v, l]) => h('div', { ...panel({ padding: '20px 10px' }), flex: 1, flexDirection: 'column', alignItems: 'center' }, texto(titular(72, { color: C.oro }), v), texto({ fontSize: 22, color: C.tenue, marginTop: 6 }, l))),
            ),
            h('div', { gap: 20, flex: 1 }, await tarjetaRecord('El más joven', masJoven, C.oro, C.oscuro), await tarjetaRecord('El más experimentado', masGrande, C.cancha, C.blanco)),
          ),
        ),
    });

    for (const [id, titulo, sub, lista5, emoji] of [
      ['estadisticas-jovenes', 'Los más jóvenes', 'Las promesas del torneo', s.masJovenes, '🌟'],
      ['estadisticas-veteranos', 'Los más experimentados', 'La experiencia también juega', s.veteranos, '🎖️'],
    ] as const) {
      lista.push({
        id,
        seccion: 'Estadísticas',
        titulo,
        formato: 'post',
        pagina: '/estadisticas/',
        texto: `${emoji} ${titulo} de la ${t.nombre}:\n${lista5.map((j, i) => `${i + 1}. ${j.nombre} (${d.por.equipos.get(j.equipo_id)!.nombre}) · ${j.edad} años`).join('\n')}\n\n👉 ${sitio}/estadisticas/\n\n${hashtags}`,
        dibujar: async () =>
          marcoPost(d, titulo, sub, h('div', { flexDirection: 'column', gap: 16 }, await Promise.all(lista5.map((j, i) => filaJugador(d, j, i, String(j.edad), 'años', 166))))),
      });
    }

    const skipJovenes = 20;
    const siguientesJovenes = estadisticasPlantillas(d.jugadores, 5, skipJovenes).masJovenes;
    if (siguientesJovenes.length) {
      const titulo = `Los más jóvenes: puestos ${skipJovenes + 1}–${skipJovenes + siguientesJovenes.length}`;
      lista.push({
        id: 'estadisticas-jovenes-21-25',
        seccion: 'Estadísticas',
        titulo,
        formato: 'post',
        pagina: '/estadisticas/',
        texto: `🌟 ${titulo} de la ${t.nombre}:\n${siguientesJovenes.map((j, i) => `${skipJovenes + i + 1}. ${j.nombre} (${d.por.equipos.get(j.equipo_id)!.nombre}) · ${j.edad} años`).join('\n')}\n\n👉 ${sitio}/estadisticas/\n\n${hashtags}`,
        dibujar: async () =>
          marcoPost(d, 'Los más jóvenes', `Puestos ${skipJovenes + 1}–${skipJovenes + siguientesJovenes.length}`, h('div', { flexDirection: 'column', gap: 16 }, await Promise.all(siguientesJovenes.map((j, i) => filaJugador(d, j, skipJovenes + i, String(j.edad), 'años', 166))))),
      });
    }

    lista.push({
      id: 'estadisticas-edad-equipos',
      seccion: 'Estadísticas',
      titulo: 'Edad promedio por equipo',
      formato: 'post',
      pagina: '/estadisticas/',
      texto: `👶👴 ¿Qué equipo es el más joven de la ${t.nombre}? ${d.por.equipos.get(s.porEquipo[0].equipo_id)!.nombre} promedia ${dec.format(s.porEquipo[0].promedioEdad!)} años y ${d.por.equipos.get(s.porEquipo.at(-1)!.equipo_id)!.nombre} es el más experimentado con ${dec.format(s.porEquipo.at(-1)!.promedioEdad!)}.\n\n👉 ${sitio}/estadisticas/\n\n${hashtags}`,
      dibujar: async () => {
        const filas = s.porEquipo.filter((e) => e.promedioEdad != null);
        const min = Math.min(...filas.map((e) => e.menor!));
        const max = Math.max(...filas.map((e) => e.mayor!));
        const pista = 330;
        const x = (v: number) => ((v - min) / Math.max(1, max - min)) * pista;
        const alto = Math.floor(920 / filas.length);
        return marcoPost(
          d,
          'Edad por equipo',
          'Del más joven al más experimentado',
          h(
            'div',
            { flexDirection: 'column' },
            h('div', { alignItems: 'center', height: 28, color: C.tenue, fontSize: 18 }, texto({ flex: 1 }, `Barra: del más joven (${min}) al más grande (${max}) · punto: promedio`), texto({ width: 80, justifyContent: 'flex-end' }, 'PROM.')),
            await Promise.all(
              filas.map(async (e, i) =>
                h(
                  'div',
                  { alignItems: 'center', height: alto, gap: 12, borderTop: `1px solid ${C.linea}` },
                  texto(titular(22, { width: 30, color: 'rgba(255,255,255,0.4)' }), i + 1),
                  await escudo(d.por.equipos.get(e.equipo_id)!, alto - 10),
                  texto(titular(Math.min(26, alto - 12), { textTransform: 'none', fontWeight: 600, flex: 1, ...unaLinea }), d.por.equipos.get(e.equipo_id)!.nombre),
                  h(
                    'div',
                    { width: pista, height: alto, position: 'relative' },
                    h('div', { position: 'absolute', left: x(e.menor!), width: Math.max(4, x(e.mayor!) - x(e.menor!)), top: alto / 2 - 3, height: 6, borderRadius: 3, background: 'rgba(255,255,255,0.25)' }),
                    h('div', { position: 'absolute', left: x(e.promedioEdad!) - 9, top: alto / 2 - 9, width: 18, height: 18, borderRadius: 18, background: C.oro, border: `3px solid ${C.oscuro}` }),
                  ),
                  texto(titular(30, { width: 80, justifyContent: 'flex-end', color: i === 0 || i === filas.length - 1 ? C.oro : C.blanco }), dec.format(e.promedioEdad!)),
                ),
              ),
            ),
          ),
        );
      },
    });

    lista.push({
      id: 'estadisticas-edades',
      seccion: 'Estadísticas',
      titulo: 'Edades y posiciones',
      formato: 'post',
      pagina: '/estadisticas/',
      texto: `📈 ¿Cuántos años tienen los jugadores de la ${t.nombre}? El grupo más numeroso es el de ${[...s.rangos].sort((a, b) => b.jugadores - a.jugadores)[0].etiqueta} años. Hay ${s.porPosicion.map((p) => `${p.jugadores} ${p.posicion === 'Portero' ? 'porteros' : p.posicion.toLowerCase() + 's'}`).join(', ')}.\n\n👉 ${sitio}/estadisticas/\n\n${hashtags}`,
      dibujar: async () => {
        const maxR = Math.max(...s.rangos.map((r) => r.jugadores));
        const pct = (n: number, de: number) => `${Math.round((n / de) * 100)}%`;
        return marcoPost(
          d,
          'Edades',
          `${s.conEdad} jugadores por rango de edad`,
          h(
            'div',
            { flexDirection: 'column', gap: 28 },
            h(
              'div',
              { ...panel({ padding: '20px 28px' }), flexDirection: 'column', gap: 12 },
              s.rangos.map((r) =>
                h(
                  'div',
                  { alignItems: 'center', height: 58, gap: 18 },
                  texto(titular(28, { width: 150, fontWeight: 600, textTransform: 'none' }), r.etiqueta),
                  h('div', { flex: 1, height: 40 }, h('div', { width: `${(r.jugadores / maxR) * 100}%`, minWidth: 6, height: 40, background: C.oro, borderRadius: '0 8px 8px 0' })),
                  texto(titular(36, { width: 70, justifyContent: 'flex-end' }), r.jugadores),
                  texto({ width: 66, justifyContent: 'flex-end', fontSize: 22, color: C.tenue }, pct(r.jugadores, s.conEdad)),
                ),
              ),
            ),
            texto(titular(28, { color: C.oro, letterSpacing: 2 }), 'Por posición'),
            h(
              'div',
              { gap: 16 },
              s.porPosicion.map((p) =>
                h(
                  'div',
                  { ...panel({ padding: '18px 10px' }), flex: 1, flexDirection: 'column', alignItems: 'center' },
                  texto(titular(26, { fontWeight: 600 }), p.posicion),
                  texto(titular(64, { color: C.oro, marginTop: 6 }), p.jugadores),
                  texto({ fontSize: 20, color: C.tenue, marginTop: 4 }, `${pct(p.jugadores, s.total)} · ${p.promedioEdad != null ? dec.format(p.promedioEdad) : '—'} años`),
                ),
              ),
            ),
          ),
        );
      },
    });
  }

  // Eliminatoria: el cuadro de dos lados con el campeón al centro, como en /eliminatoria/.
  if (d.cuadro.rondas.length) {
    const cuadro = d.cuadro;
    const lados = ladosDelCuadro(cuadro);
    const campeon = cuadro.campeon_id ? d.por.equipos.get(cuadro.campeon_id) : undefined;
    const vivos = d.equipos.length - cuadro.eliminados.length;
    const llaveImg = async (l: Llave<Partido>, ancho: number) => {
      const p = l.partido;
      const fila = async (x: LadoLlave) => {
        const e = x.equipo_id ? d.por.equipos.get(x.equipo_id) : undefined;
        const gana = x.avanza === true;
        const fuera = x.avanza === false;
        return h(
          'div',
          { alignItems: 'center', gap: 8, height: 44, padding: '0 10px 0 6px', borderTop: `1px solid ${C.linea}`, background: gana ? 'rgba(226,179,58,0.16)' : 'transparent' },
          h('div', { width: 4, height: 28, borderRadius: 2, background: gana ? C.oro : 'transparent', flexShrink: 0 }),
          e
            ? [
                texto(titular(18, { width: 26, height: 22, borderRadius: 5, background: C.linea, color: C.tenue, justifyContent: 'center', alignItems: 'center', flexShrink: 0 }), x.siembra ?? '–'),
                h('div', { opacity: fuera ? 0.4 : 1 }, await escudo(e, 30)),
                texto(titular(21, { textTransform: 'none', fontWeight: gana ? 700 : 600, flex: 1, minWidth: 0, lineHeight: 1, color: fuera ? 'rgba(255,255,255,0.4)' : C.blanco, textDecoration: fuera ? 'line-through' : 'none', lineClamp: 2 }), e.nombre),
              ]
            : texto({ flex: 1, fontSize: 18, fontStyle: 'italic', color: 'rgba(255,255,255,0.4)', ...unaLinea }, x.pendiente ?? 'Por definir'),
          texto(titular(28, { color: gana ? C.oro : C.blanco, flexShrink: 0 }), x.goles == null ? '' : `${x.goles}${x.penales != null ? ` (${x.penales})` : ''}`),
        );
      };
      return h(
        'div',
        { ...panel({ borderRadius: 12, borderColor: l.ganador_id ? 'rgba(226,179,58,0.6)' : C.linea }), flexDirection: 'column', width: ancho, overflow: 'hidden' },
        h(
          'div',
          { justifyContent: 'space-between', alignItems: 'center', height: 24, padding: '0 10px', background: 'rgba(0,0,0,0.35)', fontSize: 15, color: C.tenue },
          texto(titular(17, { color: C.oro }), l.clave),
          texto({ ...unaLinea }, p ? `${fechaCorta(p.fecha)}${p.hora ? ` · ${p.hora}` : ''}${p.estado === 'jugado' ? ' · Final' : ''}` : 'Por programar'),
        ),
        await fila(l.local),
        await fila(l.visitante),
      );
    };
    const columna = async (fase: string, llaves: Llave<Partido>[], ancho: number) =>
      h(
        'div',
        { flexDirection: 'column', width: ancho, flexShrink: 0 },
        texto(titular(24, { color: C.oro, letterSpacing: 1, justifyContent: 'center', height: 32 }), NOMBRE_FASE[fase as keyof typeof NOMBRE_FASE]),
        h('div', { flexDirection: 'column', flex: 1, justifyContent: 'space-around' }, await Promise.all(llaves.map((l) => llaveImg(l, ancho)))),
      );
    // Anchos: octavos más anchos (nombres completos), luego cuartos y semis; el centro para el campeón.
    const anchos: Record<string, number> = { octavos: 272, cuartos: 236, semifinal: 236, final: 236 };
    const centroAncho = 1824 - 2 * lados.izq.reduce((t, r) => t + anchos[r.fase], 0) - 2 * lados.izq.length * 14;
    const centro = h(
      'div',
      { flexDirection: 'column', width: centroAncho, flexShrink: 0, alignItems: 'center', justifyContent: 'center', gap: 22 },
      h(
        'div',
        { flexDirection: 'column', alignItems: 'center', width: Math.min(290, centroAncho), padding: '20px 16px', borderRadius: 18, background: campeon ? C.cancha : C.panel, border: `3px solid ${campeon ? C.oro : C.linea}` },
        texto(titular(32, { color: C.oro, letterSpacing: 3 }), 'Campeón'),
        campeon
          ? [h('div', { marginTop: 14 }, await escudo(campeon, 110)), texto(titular(30, { textTransform: 'none', marginTop: 12, textAlign: 'center', justifyContent: 'center' }), campeon.nombre)]
          : [
              h('div', { marginTop: 14, width: 110, height: 110, borderRadius: 110, border: `3px dashed ${C.linea}`, alignItems: 'center', justifyContent: 'center' }, texto(titular(64, { color: C.linea }), '?')),
              texto({ fontSize: 20, color: C.tenue, marginTop: 12, fontStyle: 'italic' }, 'Ganador de la final'),
            ],
        texto({ fontSize: 18, color: C.tenue, marginTop: 6 }, t.programacion.filter((x) => x.fase === 'final').map((x) => fechaSinAnio(x.fecha)).join(' y ')),
      ),
      lados.final ? h('div', { flexDirection: 'column', alignItems: 'center' }, texto(titular(24, { color: C.oro, letterSpacing: 1, marginBottom: 6 }), 'Final'), await llaveImg(lados.final, Math.min(260, centroAncho))) : null,
    );
    const jugados = cuadro.rondas.flatMap((r) => r.llaves).filter((l) => l.ganador_id).map((l) => {
      const g = d.por.equipos.get(l.ganador_id!)!.nombre;
      return `✅ ${g}${l.partido ? ` (${l.partido.goles_local}-${l.partido.goles_visitante})` : ''}`;
    });
    lista.push({
      id: 'eliminatoria',
      seccion: 'Eliminatoria',
      titulo: 'Cuadro de eliminatoria',
      formato: 'horizontal',
      pagina: '/eliminatoria/',
      texto: `🏆 Así va el cuadro de eliminatoria de la ${t.nombre} ${t.temporada}. ${campeon ? `¡${campeon.nombre} es el campeón! 🥇` : `Quedan ${vivos} equipos con vida.`}${jugados.length ? `\n\nAvanzan:\n${jugados.join('\n')}` : ''}\n\n👉 ${sitio}/eliminatoria/\n\n${hashtags}`,
      dibujar: async () =>
        marcoHorizontal(
          d,
          'Eliminatoria',
          campeon ? `Campeón: ${campeon.nombre}` : `${vivos} equipos con vida · En cada ronda, el mejor lugar de la tabla contra el peor`,
          h(
            'div',
            { flex: 1, gap: 14, alignItems: 'stretch' },
            await Promise.all(lados.izq.map((r) => columna(r.fase, r.llaves, anchos[r.fase]))),
            centro,
            await Promise.all(lados.der.toReversed().map((r) => columna(r.fase, r.llaves, anchos[r.fase]))),
          ),
        ),
    });
  }

  // Vistas previas de enlaces (og:image) de las páginas
  const pts = (n: number) => String(n);
  const og = (id: string, pagina: string, titulo: string, sub: string, cifras: [string, string][]) =>
    lista.push({ id: `og-${id}`, seccion: 'Vista previa de enlaces', titulo, formato: 'og', pagina, texto: '', dibujar: () => marcoOg(d, titulo, sub, cifras) });
  if (s.conEdad)
    og('estadisticas', '/estadisticas/', 'Estadísticas', 'Edades, plantillas, goles y tarjetas', [
      [pts(s.total), 'jugadores'],
      [dec.format(s.promedioEdad!), 'edad promedio'],
      [c.jugados ? dec.format(c.golesPorPartido!) : pts(s.masJovenes[0].edad), c.jugados ? 'goles por partido' : 'años, el más joven'],
    ]);
  og('grupos', '/grupos/', 'Grupos', `${d.equipos.length} equipos en ${grupos.length} grupos`, [
    [pts(d.equipos.length), 'equipos'],
    [pts(grupos.length), 'grupos'],
    [pts(t.clasifican), 'avanzan a octavos'],
  ]);
  og('posiciones', '/posiciones/', 'Posiciones', d.ultimaFecha ? `Actualizada al ${fechaSinAnio(d.ultimaFecha)}` : 'Tabla por grupo', [
    [pts(c.jugados), 'partidos jugados'],
    [pts(c.goles), 'goles'],
    [pts(grupos.length), 'grupos'],
  ]);
  og('goleadores', '/goleadores/', 'Goleadores', 'Tabla de goleo individual', [
    [pts(c.goles), 'goles'],
    [c.golesPorPartido != null ? dec.format(c.golesPorPartido) : '—', 'por partido'],
  ]);

  return lista;
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** PNG listo para subir. */
export async function renderizar(imagen: ImagenCompartir) {
  const { ancho, alto } = TAMANO[imagen.formato];
  const svg = await satori((await imagen.dibujar()) as Parameters<typeof satori>[0], { width: ancho, height: alto, fonts: cargarFuentes() });
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9, effort: 10 }).toBuffer();
}
