import Link from "next/link";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { perfilActual, puedeEditar, esAdmin } from "@/lib/sesion";
import { ESTADOS, type RamaFila } from "@/lib/tipos";
import { InsigniaEstado } from "@/components/InsigniaEstado";
import { InsigniaCaso } from "@/components/InsigniaCaso";
import { SelectorEstado } from "@/components/SelectorEstado";
import { FormularioFiltro } from "@/components/FormularioFiltro";
// import { BotonRamasAntiguas } from "@/components/BotonRamasAntiguas";
// import { BotonRamasBorradas } from "@/components/BotonRamasBorradas";
import { EnlaceCarga } from "@/components/EnlaceCarga";
import { Paginacion } from "@/components/Paginacion";
import { SelectorPorPagina } from "@/components/SelectorPorPagina";

type Filtros = {
  q?: string;
  proyecto?: string;
  estado?: string;
  motivo?: string;
  plan?: string;
  desde?: string;
  hasta?: string;
  pagina?: string;
  por?: string;
};

const OPCIONES_POR_PAGINA = [5, 10, 20, 30];
const POR_PAGINA_INICIAL = 20;

// Fecha y hora del último commit, en la zona horaria de la empresa (ZONA_HORARIA, por defecto Colombia).
// Si la rama aún no tiene esa fecha, se muestra la que tenía registrada.
function fechaCommit(iso: string | null | undefined, respaldo: string | null) {
  if (!iso) return respaldo ?? "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return respaldo ?? "—";
  return d
    .toLocaleString("sv-SE", { timeZone: process.env.ZONA_HORARIA || "America/Bogota", hour12: false })
    .slice(0, 16);
}

// Solo se aceptan fechas con formato AAAA-MM-DD.
const fechaValida = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

export default async function Ramas({ searchParams }: { searchParams: Promise<Filtros> }) {
  const f = await searchParams;
  const perfil = await perfilActual();
  const editor = puedeEditar(perfil);
  const supabase = await crearClienteServidor();

  const { data: proyectos } = await supabase.from("proyectos").select("id, nombre").order("nombre");

  const pedido = Number(f.por);
  const porPagina = OPCIONES_POR_PAGINA.includes(pedido) ? pedido : POR_PAGINA_INICIAL;
  const paginaPedida = Math.max(1, Number(f.pagina) || 1);

  const desde = fechaValida(f.desde);
  const hasta = fechaValida(f.hasta);

  // La lista se ordena por la fecha y hora del último commit (las más recientes primero) y los filtros
  // de fecha también usan esa fecha. Si todavía falta la columna «ultimo_commit» (falta correr el SQL),
  // se usa el orden de antes: por la fecha de creación.
  const construir = (conUltimoCommit: boolean) => {
    const campoFecha = conUltimoCommit ? "ultimo_commit" : "fecha_creacion";
    let consulta = supabase
      .from("ramas")
      .select(
        `id, nombre, motivo, solicitante, fecha_creacion${conUltimoCommit ? ", ultimo_commit" : ""}, url, estado, origen, existe_en_gitlab, mergeada_a_produccion, numero_caso, tiene_plan, proyecto:proyectos(id, nombre), encargados:ramas_encargados(nombre)`,
        { count: "exact" },
      );
    consulta = conUltimoCommit
      ? consulta
          .order("ultimo_commit", { ascending: false, nullsFirst: false })
          .order("fecha_creacion", { ascending: false, nullsFirst: false })
          .order("nombre")
      : consulta.order("fecha_creacion", { ascending: false, nullsFirst: false }).order("nombre");

    if (f.proyecto) consulta = consulta.eq("proyecto_id", f.proyecto);
    if (f.estado) consulta = consulta.eq("estado", f.estado);
    if (desde) consulta = consulta.gte(campoFecha, desde);
    if (hasta) consulta = consulta.lte(campoFecha, conUltimoCommit ? `${hasta}T23:59:59-05:00` : hasta);
    if (f.motivo === "falta") consulta = consulta.or("motivo.is.null,motivo.eq.").neq("estado", "archivada");
    if (f.plan === "con") consulta = consulta.eq("tiene_plan", true);
    if (f.plan === "sin") consulta = consulta.eq("tiene_plan", false);
    if (f.q) {
      // se quitan comas y paréntesis para no romper el filtro de PostgREST
      const q = f.q.replace(/[,()%]/g, " ").trim();
      if (q) consulta = consulta.or(`nombre.ilike.%${q}%,motivo.ilike.%${q}%,numero_caso.ilike.%${q}%`);
    }
    return consulta;
  };

  let conUltimoCommit = true;
  let resultado = await construir(true).range((paginaPedida - 1) * porPagina, paginaPedida * porPagina - 1);
  if (resultado.error) {
    conUltimoCommit = false;
    resultado = await construir(false).range((paginaPedida - 1) * porPagina, paginaPedida * porPagina - 1);
  }

  const total = resultado.count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const pagina = Math.min(paginaPedida, paginas);

  // Si pidieron una página que ya no existe (p. ej. tras filtrar), se muestra la última.
  if (!resultado.error && paginaPedida > paginas && total > 0) {
    resultado = await construir(conUltimoCommit).range((pagina - 1) * porPagina, pagina * porPagina - 1);
  }
  const { data, error } = resultado;
  const ramas = (data ?? []) as unknown as RamaFila[];

  const enlace = (n: number, por = porPagina) => {
    const p = new URLSearchParams();
    if (f.q) p.set("q", f.q);
    if (f.proyecto) p.set("proyecto", f.proyecto);
    if (f.estado) p.set("estado", f.estado);
    if (f.motivo) p.set("motivo", f.motivo);
    if (f.plan) p.set("plan", f.plan);
    if (desde) p.set("desde", desde);
    if (hasta) p.set("hasta", hasta);
    p.set("por", String(por));
    p.set("pagina", String(n));
    return `/ramas?${p.toString()}`;
  };

  // El diseño depende del ANCHO REAL de la lista (container queries), igual que en «Por documentar»:
  //   < @3xl : tarjetas apiladas (celular)
  //   ≥ @3xl : Rama · Motivo (con encargados y fecha debajo) · Estado · Editar
  //   ≥ @6xl : tabla completa, con Encargados y Creada en columnas propias
  const columnas = editor
    ? "@3xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_12rem_5.5rem] @6xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1.6fr)_minmax(0,0.8fr)_9rem_12rem_5.5rem]"
    : "@3xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_12rem] @6xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1.6fr)_minmax(0,0.8fr)_9rem_12rem]";

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-charcoal pb-4">
        <div>
          <h1 className="titulo-pagina">Ramas</h1>
          <p className="text-sm text-suave">{total} resultados</p>
        </div>
        {editor && (
          <div className="flex flex-wrap gap-2">
            {/* Botones de limpieza, desactivados por ahora. Para volver a usarlos: descomentar estas dos líneas y sus imports.
            {esAdmin(perfil) && <BotonRamasAntiguas />}
            {esAdmin(perfil) && <BotonRamasBorradas />}
            */}
            <Link href="/ramas/nueva" className="boton">
              Registrar rama
            </Link>
          </div>
        )}
      </header>

      <FormularioFiltro className="panel mt-5 grid grid-cols-2 items-end gap-3 p-3 sm:flex sm:flex-wrap">
        <input type="hidden" name="por" value={porPagina} />
        <div className="col-span-2 sm:min-w-[200px] sm:flex-1">
          <label htmlFor="q" className="etiqueta-campo">Buscar por nombre, motivo o caso</label>
          <input id="q" name="q" defaultValue={f.q} className="campo mt-1" />
        </div>
        <div>
          <label htmlFor="proyecto" className="etiqueta-campo">Proyecto</label>
          <select id="proyecto" name="proyecto" defaultValue={f.proyecto ?? ""} className="campo mt-1">
            <option value="">Todos</option>
            {proyectos?.map((p) => (
              <option key={p.id} value={p.id}>{p.nombre}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="estado" className="etiqueta-campo">Estado</label>
          <select id="estado" name="estado" defaultValue={f.estado ?? ""} className="campo mt-1">
            <option value="">Todos</option>
            {ESTADOS.map((e) => (
              <option key={e.valor} value={e.valor}>{e.etiqueta}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="plan" className="etiqueta-campo">Plan de trabajo</label>
          <select id="plan" name="plan" defaultValue={f.plan ?? ""} className="campo mt-1">
            <option value="">Todos</option>
            <option value="con">Con plan</option>
            <option value="sin">Sin plan</option>
          </select>
        </div>
        <div>
          <label htmlFor="desde" className="etiqueta-campo">Último commit desde</label>
          <input id="desde" name="desde" type="date" defaultValue={desde} max={hasta || undefined} className="campo mt-1" />
        </div>
        <div>
          <label htmlFor="hasta" className="etiqueta-campo">Hasta</label>
          <input id="hasta" name="hasta" type="date" defaultValue={hasta} min={desde || undefined} className="campo mt-1" />
        </div>
        <label className="col-span-2 flex items-center gap-2 pb-2 text-sm sm:col-auto">
          <input type="checkbox" name="motivo" value="falta" defaultChecked={f.motivo === "falta"} />
          Solo sin motivo
        </label>
        <button className="boton">Filtrar</button>
        <EnlaceCarga href="/ramas" texto="Limpiando filtros…" className="boton-secundario">
          Limpiar
        </EnlaceCarga>
      </FormularioFiltro>

      {error ? (
        <p role="alert" className="mt-6 text-peligro">
          No se pudieron cargar las ramas. Revisa que el esquema esté creado en Supabase.
        </p>
      ) : ramas.length === 0 ? (
        <p className="mt-6 border border-dashed border-slate p-8 text-suave">
          No hay ramas con esos filtros.
        </p>
      ) : (
        <div className="@container mt-4">
          <div className="panel">
            <div
              className={`hidden items-center gap-x-4 bg-charcoal px-3 py-2.5 text-xs font-bold uppercase tracking-wide text-white @3xl:grid ${columnas}`}
            >
              <span>Rama</span>
              <span>Motivo</span>
              <span className="hidden @6xl:block">Encargados</span>
              <span className="hidden @6xl:block">Último commit</span>
              <span>Estado</span>
              {editor && <span className="sr-only">Acciones</span>}
            </div>
            <ul>
              {ramas.map((r) => {
                const encargados = r.encargados.map((e) => e.nombre).join(", ");
                return (
                  <li
                    key={r.id}
                    className={`grid grid-cols-1 items-start gap-x-4 gap-y-2 border-b border-borde-suave px-3 py-3 last:border-0 hover:bg-fondo/60 ${columnas}`}
                  >
                    <div className="min-w-0">
                      {r.url ? (
                        <a
                          href={r.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="break-all font-mono text-[13px] font-bold text-charcoal underline-offset-2 hover:underline"
                        >
                          {r.nombre}
                        </a>
                      ) : (
                        <span className="break-all font-mono text-[13px] font-bold">{r.nombre}</span>
                      )}
                      <p className="text-xs text-suave">{r.proyecto?.nombre}</p>
                      <InsigniaCaso numeroCaso={r.numero_caso} tienePlan={r.tiene_plan} />
                    </div>

                    <div className="min-w-0">
                      {r.motivo?.trim() ? (
                        <p className="line-clamp-4">{r.motivo}</p>
                      ) : r.estado === "archivada" ? (
                        <span className="text-suave">—</span>
                      ) : (
                        <span className="bg-e-qa1-bg px-2 py-0.5 text-xs font-bold text-e-qa1-fg">
                          Falta el motivo
                        </span>
                      )}
                      <p className="mt-1 text-xs text-suave @6xl:hidden">
                        {encargados || "Sin encargados"} · <span className="tabular-nums">{fechaCommit(r.ultimo_commit, r.fecha_creacion)}</span>
                      </p>
                    </div>

                    <p className="hidden min-w-0 text-suave @6xl:block">{encargados || "—"}</p>
                    <p className="hidden whitespace-nowrap tabular-nums text-suave @6xl:block">{fechaCommit(r.ultimo_commit, r.fecha_creacion)}</p>

                    <div className="min-w-0">
                      {editor ? (
                        <SelectorEstado
                          ramaId={r.id}
                          nombre={r.nombre}
                          estado={r.estado}
                          puedePlanificar={esAdmin(perfil)}
                        />
                      ) : (
                        <InsigniaEstado estado={r.estado} />
                      )}
                      {r.mergeada_a_produccion && r.estado !== "en_produccion" && (
                        <p className="mt-1 text-xs text-e-prod-fg">GitLab indica que ya está en producción.</p>
                      )}
                      {r.existe_en_gitlab === false && r.estado !== "archivada" && (
                        <p className="mt-1 text-xs text-peligro">Ya no existe en GitLab.</p>
                      )}
                    </div>

                    {editor && (
                      <EnlaceCarga
                        href={`/ramas/${r.id}/editar`}
                        texto="Abriendo la rama…"
                        className="boton-secundario boton-chico justify-self-start whitespace-nowrap @3xl:justify-self-end"
                      >
                        Editar
                      </EnlaceCarga>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {!error && (
        <Paginacion
          pagina={pagina}
          paginas={paginas}
          total={total}
          porPagina={porPagina}
          enlace={enlace}
          selector={
            <SelectorPorPagina
              actual={porPagina}
              opciones={OPCIONES_POR_PAGINA.map((v) => ({ valor: v, href: enlace(1, v) }))}
            />
          }
        />
      )}
    </div>
  );
}
