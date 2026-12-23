import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { perfilActual, esAdmin } from "@/lib/sesion";
import { cargarConfig, cargarImagenesFijas } from "@/lib/documento-datos";
import { DOCUMENTOS } from "@/lib/documentos";
import { ConfiguracionDocumentos } from "@/components/ConfiguracionDocumentos";
import { EnlaceCarga } from "@/components/EnlaceCarga";

export default async function ConfigurarDocumentos() {
  const perfil = await perfilActual();
  if (!esAdmin(perfil)) redirect("/despliegues");

  const supabase = await crearClienteServidor();
  const configs = await Promise.all(DOCUMENTOS.map(async (documento) => ({ documento, config: await cargarConfig(supabase, documento) })));
  const imagenes = await cargarImagenesFijas(supabase);

  // Personas que son encargadas de alguna rama (cada una puede tener su firma), sin repetir y en orden alfabético.
  const { data: encargados } = await supabase.from("ramas_encargados").select("nombre");
  const personas = Array.from(new Set((encargados ?? []).map((e) => String(e.nombre).trim()).filter(Boolean))).sort(
    (a, b) => a.localeCompare(b, "es"),
  );

  return (
    <div className="max-w-4xl">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-charcoal pb-4">
        <div>
          <h1 className="titulo-pagina">Configurar documentos</h1>
          <p className="text-sm text-suave">
            Lo que se repite en cada documento de despliegue: imágenes, responsables e instalación.
          </p>
        </div>
        <EnlaceCarga href="/despliegues" texto="Volviendo a Despliegues…" className="boton-secundario">
          Volver a Despliegues
        </EnlaceCarga>
      </header>

      <div className="mt-6">
        <ConfiguracionDocumentos configs={configs} imagenes={imagenes} personas={personas} />
      </div>
    </div>
  );
}
