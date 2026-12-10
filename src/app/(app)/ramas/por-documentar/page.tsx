import { crearClienteServidor } from "@/lib/supabase/servidor";
import { perfilActual, puedeEditar, esAdmin } from "@/lib/sesion";
import { BotonYaEnProduccion } from "@/components/BotonYaEnProduccion";
import {
  TIPOS_RAMA,
  esRamaDeTrabajo,
  gitlabConfigurado,
  listarRamas,
  tipoRama,
  type TipoRama,
} from "@/lib/gitlab";
import { TablaPorDocumentar, type FilaGitlab } from "@/components/TablaPorDocumentar";
import { Paginacion } from "@/components/Paginacion";
import { FormularioFiltro } from "@/components/FormularioFiltro";
import { EnlaceCarga } from "@/components/EnlaceCarga";
import { SelectorPorPagina } from "@/components/SelectorPorPagina";

const OPCIONES_POR_PAGINA = [5, 10, 20, 30];
const POR_PAGINA_INICIAL = 30;

type Filtros = {
  q?: string;
  proyecto?: string;
  tipo?: string;
  pagina?: string;
  por?: string;
  desde?: string;
  hasta?: string;
};

// Solo se aceptan fechas con formato AAAA-MM-DD.
const fechaValida = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

// Ramas que existen en GitLab pero nadie ha registrado todavía.
export default async function PorDocumentar({ searchParams }: { searchParams: Promise<Filtros> }) {
  const f = await searchParams;
  const perfil = await perfilActual();
  const editor = puedeEditar(perfil);

  if (!gitlabConfigurado()) {
    return (
      <div role="alert" className="panel max-w-xl border-l-4 border-l-peligro p-5">
        <h1 className="font-bold">Falta conectar GitLab</h1>
        <p className="mt-1 text-sm text-suave">
          Agrega <span className="font-mono">GITLAB_TOKEN</span> en <span className="font-mono">.env.local</span>{" "}
          y reinicia <span className="font-mono">npm run dev</span>.
        </p>
      </div>
    );
  }

  const tipo = f.tipo === "todas" || TIPOS_RAMA.some((t) => t.valor === f.tipo) ? f.tipo! : "trabajo";

  const supabase = await crearClienteServidor();
  const [{ data: proyectos }, { data: registradas }] = await Promise.all([
    supabase.from("proyectos").select("id, nombre, gitlab_path").eq("vigilado", true).order("nombre"),
    supabase.from("ramas").select("proyecto_id, nombre"),
  ]);
  const yaRegistrada = new Set((registradas ?? []).map((r) => `${r.proyecto_id}|${r.nombre}`));

  const lecturas = await Promise.all(
    (proyectos ?? []).map(async (p) => {
      try {
        const filas: (FilaGitlab & { tipoRama: TipoRama })[] = (await listarRamas(p.gitlab_path))
          .filter(esRamaDeTrabajo)
          .filter((r) => !yaRegistrada.has(`${p.id}|${r.nombre}`))
          .map((r) => ({
            clave: `${p.id}|${r.nombre}`,
            proyectoId: p.id,
            proyecto: p.nombre,
            nombre: r.nombre,
            fecha: r.fecha,
            commitTitulo: r.commitTitulo,
            commitAutor: r.commitAutor,
            commitUrl: r.commitUrl,
            tipo: tipoRama(r.nombre),
            tipoRama: tipoRama(r.nombre),
          }));
        return { filas, fallo: false };
      } catch {
        return { filas: [], fallo: true };
      }
    }),
  );
  const hayErrores = lecturas.some((l) => l.fallo);
  const todasSinFiltrar = lecturas.flatMap((l) => l.filas);

  const cuentaTipo = (t: TipoRama) => todasSinFiltrar.filter((r) => r.tipoRama === t).length;

  const q = (f.q ?? "").trim().toLowerCase();
  const desde = fechaValida(f.desde);
  const hasta = fechaValida(f.hasta);
  const filtradas = todasSinFiltrar
    .filter((r) => tipo === "todas" || r.tipoRama === tipo)
    .filter((r) => !f.proyecto || r.proyectoId === f.proyecto)
    .filter(
      (r) =>
        !q ||
        r.nombre.toLowerCase().includes(q) ||
        (r.commitAutor ?? "").toLowerCase().includes(q) ||
        (r.commitTitulo ?? "").toLowerCase().includes(q),
    )
    .filter((r) => !desde || (r.fecha !== null && r.fecha >= desde))
    .filter((r) => !hasta || (r.fecha !== null && r.fecha <= hasta))
    .sort((a, b) => (b.fecha ?? "").localeCompare(a.fecha ?? ""));

  const pedido = Number(f.por);
  const porPagina = OPCIONES_POR_PAGINA.includes(pedido) ? pedido : POR_PAGINA_INICIAL;

  const paginas = Math.max(1, Math.ceil(filtradas.length / porPagina));
  const pagina = Math.min(Math.max(1, Number(f.pagina) || 1), paginas);
  const visibles = filtradas.slice((pagina - 1) * porPagina, pagina * porPagina);

  const enlace = (n: number, por = porPagina) => {
    const p = new URLSearchParams();
    if (f.q) p.set("q", f.q);
    if (f.proyecto) p.set("proyecto", f.proyecto);
    if (f.tipo) p.set("tipo", f.tipo);
    if (desde) p.set("desde", desde);
    if (hasta) p.set("hasta", hasta);
    p.set("por", String(por));
    p.set("pagina", String(n));
    return `/ramas/por-documentar?${p.toString()}`;
  };

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-charcoal pb-4">
        <div>
          <h1 className="titulo-pagina">Por documentar</h1>
          <p className="text-sm text-suave">
            {todasSinFiltrar.length} ramas de GitLab sin registrar: {cuentaTipo("trabajo")} de trabajo,{" "}
            {cuentaTipo("despliegue")} de despliegue o respaldo y {cuentaTipo("base")} base.
          </p>
        </div>
        {esAdmin(perfil) && <BotonYaEnProduccion />}
      </header>

      <FormularioFiltro
        texto="Leyendo GitLab…"
        className="panel mt-5 flex flex-wrap items-end gap-3 p-3"
      >
        <input type="hidden" name="por" value={porPagina} />
        <div className="min-w-[200px] flex-1">
          <label htmlFor="q" className="etiqueta-campo">Buscar por rama, commit o autor</label>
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
          <label htmlFor="tipo" className="etiqueta-campo">Tipo</label>
          <select id="tipo" name="tipo" defaultValue={tipo} className="campo mt-1">
            {TIPOS_RAMA.map((t) => (
              <option key={t.valor} value={t.valor}>{t.etiqueta}</option>
            ))}
            <option value="todas">Todas</option>
          </select>
        </div>
        <div>
          <label htmlFor="desde" className="etiqueta-campo">Último cambio desde</label>
          <input id="desde" name="desde" type="date" defaultValue={desde} max={hasta || undefined} className="campo mt-1" />
        </div>
        <div>
          <label htmlFor="hasta" className="etiqueta-campo">Hasta</label>
          <input id="hasta" name="hasta" type="date" defaultValue={hasta} min={desde || undefined} className="campo mt-1" />
        </div>
        <button className="boton">Filtrar</button>
        <EnlaceCarga
          href="/ramas/por-documentar"
          texto="Leyendo GitLab…"
          className="boton-secundario"
        >
          Limpiar
        </EnlaceCarga>
      </FormularioFiltro>

      {hayErrores && (
        <p role="alert" className="mt-4 border-l-4 border-peligro pl-3 text-sm text-peligro">
          Algunos proyectos no se pudieron leer en GitLab; la lista puede estar incompleta.
        </p>
      )}

      <p className="mt-4 text-sm text-suave">{filtradas.length} resultados</p>

      <TablaPorDocumentar
        filas={visibles}
        todas={filtradas.map((r) => r.clave)}
        editor={editor}
      />

      <Paginacion
        pagina={pagina}
        paginas={paginas}
        total={filtradas.length}
        porPagina={porPagina}
        enlace={enlace}
        selector={
          <SelectorPorPagina
            actual={porPagina}
            opciones={OPCIONES_POR_PAGINA.map((v) => ({ valor: v, href: enlace(1, v) }))}
          />
        }
      />
    </div>
  );
}
