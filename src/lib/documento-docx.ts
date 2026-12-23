// Genera el Word «Documento para Despliegue» con el mismo formato de los documentos existentes
// (encabezado con logo, pie con banner, títulos azules, tablas y firmas). Solo servidor.

import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  UnderlineType,
  WidthType,
} from "docx";
import {
  CAPTURAS,
  claveFirmaPersona,
  fechaDocumento,
  separarNombres,
  type DatosDocumento,
  type NombreDocumento,
} from "@/lib/documentos";
import type { RepoCargado } from "@/lib/documento-datos";

export type ImagenBuf = { data: Buffer; tipo: "png" | "jpg"; ancho: number; alto: number };

/** Reconoce PNG o JPG y lee su tamaño. Devuelve null si no es una imagen válida. */
export function leerImagen(buf: Buffer): ImagenBuf | null {
  if (buf.length > 24 && buf[0] === 0x89 && buf.toString("latin1", 1, 4) === "PNG") {
    return { data: buf, tipo: "png", ancho: buf.readUInt32BE(16), alto: buf.readUInt32BE(20) };
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      const marca = buf[i + 1];
      // Marcadores SOF (excepto DHT, JPG y DAC): traen el alto y el ancho.
      if (marca >= 0xc0 && marca <= 0xcf && marca !== 0xc4 && marca !== 0xc8 && marca !== 0xcc) {
        return { data: buf, tipo: "jpg", alto: buf.readUInt16BE(i + 5), ancho: buf.readUInt16BE(i + 7) };
      }
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  return null;
}

export type EntradaDocumento = {
  fecha: string; // AAAA-MM-DD
  documento: NombreDocumento;
  repos: RepoCargado[];
  datos: DatosDocumento;
  produccion: string; // nombre de la rama de producción
  urlRepo: (repo: RepoCargado) => string;
  imagenesFijas: Record<string, ImagenBuf | undefined>;
  capturas: Record<string, ImagenBuf[]>; // clave: `${proyectoId}|${tipoDeCaptura}`
  variables: ImagenBuf[];
};

// Ancho útil de la página: 8910 twips (las tablas de abajo suman eso).
const MAX_PX = 590; // ancho máximo de una imagen en el texto (px a 96 ppp)

const borde = { style: BorderStyle.SINGLE, size: 4, color: "BFBFBF" };
const bordes = { top: borde, bottom: borde, left: borde, right: borde };

const escalar = (img: ImagenBuf, maxAncho: number) => {
  const ancho = Math.min(img.ancho, maxAncho);
  return { width: ancho, height: Math.max(1, Math.round((img.alto * ancho) / img.ancho)) };
};

const ejecutarImagen = (img: ImagenBuf, maxAncho: number) =>
  new ImageRun({ type: img.tipo, data: img.data, transformation: escalar(img, maxAncho) });

const parrafo = (texto: string, negrita = false) =>
  new Paragraph({ children: [new TextRun({ text: texto, bold: negrita })] });
const titulo1 = (texto: string) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(texto)] });
const titulo2 = (texto: string) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(texto)] });
const vineta = (texto: string) =>
  new Paragraph({ numbering: { reference: "vinetas", level: 0 }, spacing: { after: 60 }, children: [new TextRun(texto)] });
const imagenSuelta = (img: ImagenBuf) => new Paragraph({ children: [ejecutarImagen(img, MAX_PX)] });

function tabla(anchos: number[], encabezado: string[], filas: (string | Paragraph[])[][]) {
  const celda = (contenido: string | Paragraph[], ancho: number, cabecera: boolean) =>
    new TableCell({
      width: { size: ancho, type: WidthType.DXA },
      borders: bordes,
      shading: cabecera ? { type: ShadingType.CLEAR, fill: "F2F2F2", color: "auto" } : undefined,
      margins: { top: 60, bottom: 60, left: 108, right: 108 },
      children:
        typeof contenido === "string"
          ? [new Paragraph({ spacing: { after: 0 }, children: [new TextRun({ text: contenido, bold: cabecera, size: 20 })] })]
          : contenido,
    });
  return new Table({
    width: { size: anchos.reduce((a, b) => a + b, 0), type: WidthType.DXA },
    // Ancho fijo: sin esto Word ensancha la columna para que quepa un hash largo y la tabla se sale de la página.
    layout: TableLayoutType.FIXED,
    columnWidths: anchos,
    rows: [
      new TableRow({ tableHeader: true, children: encabezado.map((t, i) => celda(t, anchos[i], true)) }),
      ...filas.map((f) => new TableRow({ children: f.map((c, i) => celda(c, anchos[i], false)) })),
    ],
  });
}

// Texto azul y subrayado que abre la dirección al hacer clic, como en los documentos existentes.
const enlace = (url: string): Paragraph[] => [
  new Paragraph({
    spacing: { after: 0 },
    children: [
      new ExternalHyperlink({
        link: url,
        children: [new TextRun({ text: url, color: "0563C1", underline: { type: UnderlineType.SINGLE } })],
      }),
    ],
  }),
];

const espacio = () => new Paragraph({ spacing: { after: 120 }, children: [] });

export async function construirDocumento(e: EntradaDocumento): Promise<Buffer> {
  const { datos } = e;
  // Lo escrito en el asistente manda; si no hay nada, se usa lo registrado en la app.
  const encargadoDe = (x: { id: string; encargados: string }) => datos.detalle[x.id]?.encargados || x.encargados;
  const cambiosDe = (x: { id: string; motivo: string }) => datos.detalle[x.id]?.cambios || x.motivo;
  const hijos: (Paragraph | Table)[] = [];
  const nombreProyecto = "SGDE"; // los documentos ADMIN también llevan «SGDE» como proyecto

  hijos.push(titulo1("Documento para Despliegue"), espacio());
  hijos.push(parrafo(`Fecha:  ${fechaDocumento(e.fecha)}`));

  hijos.push(titulo2("Información General"), espacio());
  hijos.push(vineta(`Nombre del Proyecto: ${nombreProyecto}`));
  hijos.push(vineta(`Fecha de Despliegue: ${fechaDocumento(e.fecha)}`));
  // Responsables: los encargados de todas las ramas del documento, sin repetir y en el orden en que salen.
  const responsables = Array.from(new Set(e.repos.flatMap((r) => r.ramas.flatMap((x) => separarNombres(encargadoDe(x))))));
  hijos.push(vineta(`Responsables: ${responsables.join(", ")}`));
  if (datos.correo.trim()) hijos.push(vineta(`Correo de contacto: ${datos.correo}`));

  hijos.push(titulo2("Descripción del Despliegue"));
  hijos.push(parrafo("Se despliega las siguientes actividades:"));
  datos.actividades.filter((a) => a.trim()).forEach((a) => hijos.push(vineta(a.trim())));

  hijos.push(titulo2("Repositorios Afectados y Detalle de Ramas"));
  hijos.push(titulo2("Repositorios Afectados"), espacio());
  hijos.push(
    tabla(
      [1300, 2100, 2200, 3310],
      ["Tipo", "Repositorio", "Rama a desplegar (Producción)", "URL del Repositorio"],
      e.repos.map((r) => [r.tipo, r.repo, e.produccion, enlace(e.urlRepo(r))]),
    ),
    espacio(),
  );

  for (const r of e.repos) {
    hijos.push(titulo2(`Ramas que se deben unificar antes del despliegue ${r.tipo}`));
    hijos.push(
      tabla(
        [1900, 2400, 1700, 2910],
        ["Repositorio", "Rama Origen (Feature/Hotfix)", "Encargado", "Cambios Realizados"],
        r.ramas.map((x) => [r.repo, x.nombre, encargadoDe(x), cambiosDe(x)]),
      ),
      espacio(),
    );
  }

  hijos.push(titulo2("Merge Realizado"), espacio());
  hijos.push(
    tabla(
      [1800, 2100, 1400, 1200, 2410], // la última (hash de 40 caracteres) es la más ancha y se parte en dos líneas
      ["Repositorio", "Rama Origen", "Rama Destino", "Encargado", "Commit Merge"],
      e.repos.flatMap((r) => r.ramas.map((x) => [r.repo, x.nombre, e.produccion, encargadoDe(x), datos.commits[x.id] ?? ""])),
    ),
    espacio(),
  );
  for (const r of e.repos) {
    const ultima = r.ramas[r.ramas.length - 1];
    hijos.push(vineta(`Commit producción ${r.tipo}: ${ultima ? (datos.commits[ultima.id] ?? "") : ""}`));
  }
  if (e.variables.length) {
    hijos.push(vineta("Variables de Entorno"));
    e.variables.forEach((img) => hijos.push(imagenSuelta(img)));
  }

  hijos.push(titulo2("Forma de Instalación"));
  for (const r of e.repos) {
    hijos.push(titulo2(r.tipo));
    const lineas = (datos.instalacion[r.tipo] ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    (lineas.length ? lineas : ["No aplica"]).forEach((l) => hijos.push(vineta(l)));
  }
  hijos.push(titulo2("Requisitos previos "), parrafo(datos.requisitos.trim() || "No aplica"));
  hijos.push(titulo2("Observaciones y Notas"), parrafo(datos.observaciones.trim() || "No aplica"));

  hijos.push(titulo2("Evidencia Despliegue "), espacio());
  for (const r of e.repos) {
    hijos.push(titulo2(r.tipo));
    for (const c of CAPTURAS) {
      const imagenes = e.capturas[`${r.proyectoId}|${c.clave}`] ?? [];
      if (!imagenes.length) continue;
      hijos.push(parrafo(`${c.etiqueta}:`));
      imagenes.forEach((img) => hijos.push(imagenSuelta(img)));
    }
  }

  hijos.push(titulo2("Aprobaciones"), espacio());
  const firma = (clave: string) => {
    const img = e.imagenesFijas[clave];
    return [new Paragraph({ spacing: { after: 0 }, children: img ? [ejecutarImagen(img, 130)] : [new TextRun("")] })];
  };
  hijos.push(
    tabla(
      [2600, 3000, 3310],
      ["Rol", "Nombre", "Firma/Confirmación"],
      [
        // Primero cada responsable de las ramas (con su firma, si está subida), luego quien carga y, al final, quien revisa.
        ...responsables.map((n) => ["Responsable", n, firma(claveFirmaPersona(n))]),
        ["Responsable de carga", datos.responsable_carga, firma("firma_responsable_carga")],
        ["Revisado por", datos.lider, firma("firma_lider")],
      ],
    ),
  );

  const logo = e.imagenesFijas.logo;
  const banner = e.imagenesFijas.banner;

  const doc = new Document({
    creator: "Registro de ramas",
    title: `Despliegue ${fechaDocumento(e.fecha)} ${e.documento}`,
    styles: {
      default: {
        document: { run: { font: "Cambria", size: 22 }, paragraph: { spacing: { after: 200, line: 276 } } },
      },
      paragraphStyles: [
        {
          id: "Heading1",
          name: "heading 1",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { font: "Calibri", bold: true, size: 28, color: "365F91" },
          paragraph: { keepNext: true, keepLines: true, spacing: { before: 480, after: 0 } },
        },
        {
          id: "Heading2",
          name: "heading 2",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { font: "Calibri", bold: true, size: 26, color: "4F81BD" },
          paragraph: { keepNext: true, keepLines: true, spacing: { before: 200, after: 0 } },
        },
      ],
    },
    numbering: {
      config: [
        {
          reference: "vinetas",
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "•",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 720, hanging: 360 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 12240, height: 15840 },
            margin: { top: 1620, right: 1530, bottom: 1440, left: 1800, header: 500, footer: 300 },
          },
        },
        headers: {
          default: new Header({
            children: [new Paragraph({ children: logo ? [ejecutarImagen(logo, 170)] : [new TextRun("")] })],
          }),
        },
        footers: {
          default: new Footer({
            children: [new Paragraph({ children: banner ? [ejecutarImagen(banner, 594)] : [new TextRun("")] })],
          }),
        },
        children: hijos,
      },
    ],
  });

  return Packer.toBuffer(doc);
}
