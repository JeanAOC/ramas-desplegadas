import Link from "next/link";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { perfilActual, puedeEditar, esAdmin } from "@/lib/sesion";
import { ESTADOS, type RamaFila } from "@/lib/tipos";
import { InsigniaEstado } from "@/components/InsigniaEstado";
import { SelectorEstado } from "@/components/SelectorEstado";
import { FormularioFiltro } from "@/components/FormularioFiltro";
import { EnlaceCarga } from "@/components/EnlaceCarga";
import { Paginacion } from "@/components/Paginacion";
import { SelectorPorPagina } from "@/components/SelectorPorPagina";

type Filtros = {
  q?: string;
  proyecto?: string;
  estado?: string;
  motivo?: string;
  desde?: string;
  hasta?: string;
  pagina?: string;
  por?: string;
};

const OPCIONES_POR_PAGINA = [5, 10, 20, 30];
const POR_PAGINA_INICIAL = 20;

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

  let consulta = supabase
    .from("ramas")
    .select(
      "id, nombre, motivo, solicitante, fecha_creacion, url, estado, origen, existe_en_gitlab, mergeada_a_produccion, proyecto:proyectos(id, nombre), encargados:ramas_encargados(nombre)",
      { count: "exact" },
    )
    .order("fecha_creacion", { ascending: false, nullsFirst: false })
    .order("nombre");

  if (f.proyecto) consulta = consulta.eq("proyecto_id", f.proyecto);
  if (f.estado) consulta = consulta.eq("estado", f.estado);
  const desde = fechaValida(f.desde);
  const hasta = fechaValida(f.hasta);
  if (desde) consulta = consulta.gte("fecha_creacion", desde);
  if (hasta) consulta = consulta.lte("fecha_creacion", hasta);
  if (f.motivo === "falta") consulta = consulta.or("motivo.is.null,motivo.eq.").neq("estado", "archivada");
  if (f.q) {
    // se quitan comas y paréntesis para no romper el filtro de PostgREST
    const q = f.q.replace(/[,()%]/g, " ").trim();
    if (q) consulta = consulta.or(`nombre.ilike.%${q}%,motivo.ilike.%${q}%`);
  }

  let resultado = await consulta.range((paginaPedida - 1) * porPagina, paginaPedida * porPagina - 1);

  const total = resultado.count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const pagina = Math.min(paginaPedida, paginas);

  // Si pidieron una página que ya no existe (p. ej. tras filtrar), se muestra la última.
  if (!resultado.error && paginaPedida > paginas && total > 0) {
    resultado = await consulta.range((pagina - 1) * porPagina, pagina * porPagina - 1);
  }
  const { data, error } = resultado;
  const ramas = (data ?? []) as unknown as RamaFila[];

  const enlace = (n: number, por = porPagina) => {
    const p = new URLSearchParams();
    if (f.q) p.set("q", f.q);
    if (f.proyecto) p.set("proyecto", f.proyecto);
    if (f.estado) p.set("estado", f.estado);
    if (f.motivo) p.set("motivo", f.motivo);
    if (desde) p.set("desde", desde);
    if (hasta) p.set("hasta", hasta);
    p.set("por", String(por));
    p.set("pagina", String(n));
    return `/ramas?${p.toString()}`;
  };

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-charcoal pb-4">
        <div>
          <h1 className="titulo-pagina">Ramas</h1>
          <p className="text-sm text-suave">{total} resultados</p>
        </div>
        {editor && (
          <Link href="/ramas/nueva" className="boton">
            Registrar rama
          </Link>
        )}
      </header>

      <FormularioFiltro className="panel mt-5 flex flex-wrap items-end gap-3 p-3">
        <input type="hidden" name="por" value={porPagina} />
        <div className="min-w-[200px] flex-1">
          <label htmlFor="q" className="etiqueta-campo">Buscar por nombre o motivo</label>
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
          <label htmlFor="desde" className="etiqueta-campo">Creada desde</label>
          <input id="desde" name="desde" type="date" defaultValue={desde} max={hasta || undefined} className="campo mt-1" />
        </div>
        <div>
          <label htmlFor="hasta" className="etiqueta-campo">Hasta</label>
          <input id="hasta" name="hasta" type="date" defaultValue={hasta} min={desde || undefined} className="campo mt-1" />
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm">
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
        <div className="panel mt-4 overflow-x-auto">
          <table className="w-full min-w-[900px] text-left">
            <thead className="bg-charcoal text-xs uppercase tracking-wide text-white">
              <tr>
                <th className="px-3 py-2.5 font-bold">Rama</th>
                <th className="px-3 py-2.5 font-bold">Motivo</th>
                <th className="px-3 py-2.5 font-bold">Encargados</th>
                <th className="px-3 py-2.5 font-bold">Creada</th>
                <th className="px-3 py-2.5 font-bold">Estado</th>
                {editor && <th className="px-3 py-2.5 font-bold"><span className="sr-only">Acciones</span></th>}
              </tr>
            </thead>
            <tbody>
              {ramas.map((r) => (
                <tr key={r.id} className="border-b border-borde-suave align-top last:border-0 hover:bg-fondo/60">
                  <td className="px-3 py-3">
                    {r.url ? (
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[13px] font-bold text-charcoal underline-offset-2 hover:underline"
                      >
                        {r.nombre}
                      </a>
                    ) : (
                      <span className="font-mono text-[13px] font-bold">{r.nombre}</span>
                    )}
                    <p className="text-xs text-suave">{r.proyecto?.nombre}</p>
                  </td>
                  <td className="max-w-md px-3 py-3">
                    {r.motivo?.trim() ? (
                      r.motivo
                    ) : r.estado === "archivada" ? (
                      <span className="text-suave">—</span>
                    ) : (
                      <span className="bg-e-qa1-bg px-2 py-0.5 text-xs font-bold text-e-qa1-fg">
                        Falta el motivo
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-suave">{r.encargados.map((e) => e.nombre).join(", ") || "—"}</td>
                  <td className="whitespace-nowrap px-3 py-3 tabular-nums text-suave">{r.fecha_creacion ?? "—"}</td>
                  <td className="px-3 py-3">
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
                      <p className="mt-1 max-w-[180px] text-xs text-e-prod-fg">GitLab indica que ya está en producción.</p>
                    )}
                    {r.existe_en_gitlab === false && r.estado !== "archivada" && (
                      <p className="mt-1 max-w-[180px] text-xs text-peligro">Ya no existe en GitLab.</p>
                    )}
                  </td>
                  {editor && (
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <EnlaceCarga
                        href={`/ramas/${r.id}/editar`}
                        texto="Abriendo la rama…"
                        className="boton-secundario boton-chico"
                      >
                        Editar
                      </EnlaceCarga>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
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
