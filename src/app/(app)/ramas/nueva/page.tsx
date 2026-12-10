import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { perfilActual, puedeEditar } from "@/lib/sesion";
import { consultarRama, gitlabConfigurado } from "@/lib/gitlab";
import { FormularioRama, type InfoGitlab } from "@/components/FormularioRama";
import { EnlaceCarga } from "@/components/EnlaceCarga";

export default async function NuevaRama({
  searchParams,
}: {
  searchParams: Promise<{ proyecto?: string; nombre?: string }>;
}) {
  const { proyecto, nombre } = await searchParams;
  const perfil = await perfilActual();
  if (!puedeEditar(perfil)) redirect("/ramas");

  const supabase = await crearClienteServidor();
  const [{ data: proyectos }, { data: personas }] = await Promise.all([
    supabase.from("proyectos").select("id, nombre, gitlab_path").order("nombre"),
    supabase.from("perfiles").select("id, nombre").order("nombre"),
  ]);

  const gitlabListo = gitlabConfigurado();
  const proyectoElegido = (proyectos ?? []).find((p) => p.id === proyecto);

  // Si llega con proyecto y rama (desde "Por documentar"), vienen de GitLab y quedan fijos.
  const bloqueada = !!(proyectoElegido && nombre);
  let info: InfoGitlab | null = null;
  let ramaAusente = false;

  if (bloqueada && gitlabListo && proyectoElegido && nombre) {
    const consulta = await consultarRama(proyectoElegido.gitlab_path, nombre);
    if (consulta.estado === "no_existe") ramaAusente = true;
    if (consulta.estado === "existe") {
      info = {
        commitTitulo: consulta.rama.commitTitulo,
        commitAutor: consulta.rama.commitAutor,
        fecha: consulta.rama.fecha,
        commitUrl: consulta.rama.commitUrl,
      };
    }
  }

  return (
    <div>
      <header className="border-b-2 border-charcoal pb-4">
        <h1 className="titulo-pagina">Registrar rama</h1>
        <p className="text-sm text-suave">Quedará a tu nombre como solicitante.</p>
      </header>

      {ramaAusente ? (
        <div role="alert" className="panel mt-6 max-w-2xl border-l-4 border-l-peligro p-5">
          <h2 className="font-bold">Esa rama ya no existe en GitLab</h2>
          <p className="mt-1 text-sm text-suave">
            <span className="font-mono">{nombre}</span> no aparece en el proyecto{" "}
            <strong>{proyectoElegido?.nombre}</strong>. Quizá se borró o se renombró. Vuelve a la lista y elige otra.
          </p>
          <EnlaceCarga href="/ramas/por-documentar" texto="Leyendo GitLab…" className="boton mt-4">
            Volver a Por documentar
          </EnlaceCarga>
        </div>
      ) : (
        <FormularioRama
          proyectos={(proyectos ?? []).map((p) => ({ id: p.id, nombre: p.nombre }))}
          personas={personas ?? []}
          yoId={perfil.id}
          proyectoInicial={bloqueada ? (proyecto ?? "") : ""}
          nombreInicial={bloqueada ? (nombre ?? "") : ""}
          bloqueada={bloqueada}
          info={info}
          gitlabListo={gitlabListo}
        />
      )}
    </div>
  );
}
