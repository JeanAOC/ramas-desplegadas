"use client";

import { useState } from "react";
import { guardarConfigDocumento, quitarImagenFija, subirImagenFija } from "@/app/(app)/despliegues/documento-acciones";
import { useAvisos } from "@/components/Avisos";
import { aBase64, reducirImagen } from "@/lib/imagen-cliente";
import { IMAGENES_FIJAS, claveFirmaPersona, type ConfigDocumento, type NombreDocumento } from "@/lib/documentos";

type Props = {
  configs: { documento: NombreDocumento; config: ConfigDocumento }[];
  imagenes: { clave: string; tipo: string; base64: string }[];
  personas: string[]; // encargados de ramas, para subir la firma de cada uno
};

// Pantalla «Configurar documentos»: imágenes fijas (logo, banner, firmas) y textos de cada documento.
export function ConfiguracionDocumentos({ configs, imagenes, personas }: Props) {
  const { ejecutar, confirmar } = useAvisos();

  async function subir(clave: string, archivo: File) {
    await ejecutar({
      cargando: "Subiendo la imagen…",
      exito: "Imagen guardada",
      fallo: "No se pudo subir la imagen",
      accion: async () => {
        try {
          const { blob, tipo } = await reducirImagen(archivo, {
            anchoMax: clave === "banner" ? 1600 : clave === "logo" ? 700 : 500, // las firmas (500) son más pequeñas
            formato: "png",
          });
          return await subirImagenFija(clave, tipo, await aBase64(blob));
        } catch {
          return { error: "No se pudo procesar la imagen. Prueba con otra." };
        }
      },
    });
  }

  async function quitar(clave: string, etiqueta: string) {
    const seguro = await confirmar({
      titulo: "¿Quitar la imagen?",
      mensaje: `Los documentos nuevos saldrán sin «${etiqueta}» hasta que subas otra.`,
      textoConfirmar: "Sí, quitar",
      peligro: true,
    });
    if (!seguro) return;
    await ejecutar({
      cargando: "Quitando la imagen…",
      exito: "Imagen quitada",
      fallo: "No se pudo quitar",
      accion: () => quitarImagenFija(clave),
    });
  }

  // Tarjeta con la vista previa de una imagen y sus botones; sirve para las imágenes fijas y para cada firma.
  const tarjeta = (clave: string, etiqueta: string) => {
    const actual = imagenes.find((x) => x.clave === clave);
    return (
      <li key={clave} className="panel p-3">
        <p className="text-sm font-bold">{etiqueta}</p>
        <div className="mt-2 flex h-24 items-center justify-center bg-fondo">
          {actual ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`data:${actual.tipo};base64,${actual.base64}`}
              alt={etiqueta}
              className="max-h-24 max-w-full object-contain"
            />
          ) : (
            <span className="text-xs text-suave">Sin imagen</span>
          )}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <label className="boton-secundario boton-chico cursor-pointer">
            {actual ? "Cambiar imagen" : "Subir imagen"}
            <input
              type="file"
              accept="image/png,image/jpeg"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void subir(clave, f);
              }}
            />
          </label>
          {actual && (
            <button type="button" onClick={() => quitar(clave, etiqueta)} className="boton-peligro boton-chico">
              Quitar
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-8">
      <section aria-labelledby="imagenes-fijas">
        <h2 id="imagenes-fijas" className="text-sm font-bold">
          Imágenes fijas
        </h2>
        <p className="mt-1 text-sm text-suave">
          Se guardan en la base de datos de la app, no en el repositorio. Se reducen solas al subirlas.
        </p>
        <ul className="mt-3 grid gap-4 sm:grid-cols-2">{IMAGENES_FIJAS.map((i) => tarjeta(i.clave, i.etiqueta))}</ul>
      </section>

      <section aria-labelledby="firmas-responsables">
        <h2 id="firmas-responsables" className="text-sm font-bold">
          Firmas de los responsables
        </h2>
        <p className="mt-1 text-sm text-suave">
          Cada encargado de una rama aparece en la tabla de «Aprobaciones» al final del documento, con su firma. Aquí
          salen las personas que ya son encargadas de alguna rama.
        </p>
        {personas.length === 0 ? (
          <p className="mt-3 text-sm text-suave">Todavía no hay encargados registrados.</p>
        ) : (
          <ul className="mt-3 grid gap-4 sm:grid-cols-2">
            {personas.map((n) => tarjeta(claveFirmaPersona(n), `Firma de ${n}`))}
          </ul>
        )}
      </section>

      {configs.map((c) => (
        <FormularioDocumento key={c.documento} documento={c.documento} inicial={c.config} />
      ))}
    </div>
  );
}

function FormularioDocumento({ documento, inicial }: { documento: NombreDocumento; inicial: ConfigDocumento }) {
  const { ejecutar } = useAvisos();
  const [v, setV] = useState<ConfigDocumento>(inicial);
  const poner = (campo: keyof ConfigDocumento, valor: string) => setV((prev) => ({ ...prev, [campo]: valor }));
  const id = (c: string) => `${documento.replace(/\s/g, "-")}-${c}`;

  const campo = (c: keyof ConfigDocumento, etiqueta: string) => (
    <div>
      <label htmlFor={id(c)} className="etiqueta-campo">
        {etiqueta}
      </label>
      <input id={id(c)} value={v[c]} onChange={(e) => poner(c, e.target.value)} className="campo mt-1" />
    </div>
  );
  const area = (c: keyof ConfigDocumento, etiqueta: string, ayuda?: string) => (
    <div>
      <label htmlFor={id(c)} className="etiqueta-campo">
        {etiqueta}
      </label>
      <textarea id={id(c)} rows={2} value={v[c]} onChange={(e) => poner(c, e.target.value)} className="campo mt-1" />
      {ayuda && <p className="mt-1 text-xs text-suave">{ayuda}</p>}
    </div>
  );

  return (
    <section aria-labelledby={id("titulo")} className="panel p-4">
      <h2 id={id("titulo")} className="text-sm font-bold">
        Documento «{documento}»
      </h2>
      <fieldset className="mt-3">
        <legend className="text-xs font-bold text-suave">
          Aparece arriba, en «Información General» del documento
        </legend>
        <p className="mt-1 text-xs text-suave">
          Los responsables salen solos: son los encargados de cada rama. Si dejas vacío el correo, no se muestra.
        </p>
        <div className="mt-2">{campo("correo", "Correo de contacto")}</div>
      </fieldset>
      <fieldset className="mt-4">
        <legend className="text-xs font-bold text-suave">
          Aparece al final, en la tabla de «Aprobaciones» (con su firma)
        </legend>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {campo("responsable_carga", "Responsable de carga")}
          {campo("lider", "Revisado por")}
        </div>
      </fieldset>
      <div className="mt-3 space-y-3">
        {area("instalacion_frontend", "Forma de instalación · FrontEnd", "Una línea por viñeta.")}
        {area("instalacion_backend", "Forma de instalación · BackEnd", "Una línea por viñeta.")}
        {area("requisitos", "Requisitos previos")}
        {area("observaciones", "Observaciones y notas")}
      </div>
      <button
        type="button"
        className="boton mt-4"
        onClick={() =>
          ejecutar({
            cargando: "Guardando…",
            exito: "Configuración guardada",
            fallo: "No se pudo guardar",
            accion: () => guardarConfigDocumento(documento, v),
          })
        }
      >
        Guardar «{documento}»
      </button>
    </section>
  );
}
