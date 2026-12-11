// Fondo decorativo del login: un gráfico de ramas de git (como el de GitLab) con línea principal,
// ramas que salen y se vuelven a unir (merge), commits, etiquetas de rama y códigos de commit.
// Los nombres son inventados y genéricos; no son ramas reales.
//
// Movimiento (todo con CSS, de bajo costo, y apagado con "reducir movimiento"):
//  - al cargar, las líneas se dibujan de izquierda a derecha y los commits aparecen detrás;
//  - después, trazos cortos viajan por las ramas (capa aparte) y los merges "respiran";
//
// Se dibuja dos veces con los mismos datos: en horizontal para pantallas anchas y en vertical
// (ejes intercambiados) para celulares, donde el horizontal quedaría recortado.

type Rama = {
  x1: number; // dónde sale
  x2: number; // dónde se une de nuevo
  desde: number; // y de la línea de la que sale
  y: number; // y de la rama
  color: string;
  nombre: string;
  commits: number;
  sinCodigos?: boolean; // no dibujar códigos de commit (estorban a una sub-rama)
  halo?: boolean; // el merge "respira" con un aro que se expande
};

const PRINCIPAL = 450;
const SLATE = "#708090";

const RAMAS: Rama[] = [
  // Regla: una sub-rama sale y se une SOBRE el tramo recto de su rama madre
  // (de madre.x1 + 100 a madre.x2 - 100), a la misma altura (desde = madre.y).
  { x1: 40, x2: 560, desde: PRINCIPAL, y: 340, color: "#0f766e", nombre: "fix_login", commits: 3 },
  { x1: 140, x2: 460, desde: 340, y: 215, color: "#1d4ed8", nombre: "fix_texto", commits: 2 },
  { x1: 600, x2: 1020, desde: PRINCIPAL, y: 120, color: "#a16207", nombre: "feat_reportes", commits: 3, sinCodigos: true, halo: true },
  { x1: 700, x2: 920, desde: 120, y: 230, color: "#0e7490", nombre: "feat_grafico", commits: 1 },
  { x1: 150, x2: 720, desde: PRINCIPAL, y: 700, color: "#c2410c", nombre: "fix_filtros", commits: 4 },
  { x1: 250, x2: 620, desde: 700, y: 810, color: "#4d7c0f", nombre: "fix_estilos", commits: 3 },
  { x1: 1060, x2: 1560, desde: PRINCIPAL, y: 330, color: "#9f1239", nombre: "hotfix_pdf", commits: 3, halo: true },
  { x1: 1160, x2: 1460, desde: 330, y: 205, color: SLATE, nombre: "wip_menu", commits: 2 },
  { x1: 860, x2: 1400, desde: PRINCIPAL, y: 720, color: "#17407a", nombre: "feat_usuarios", commits: 3, sinCodigos: true },
  { x1: 970, x2: 1300, desde: 720, y: 640, color: "#b45309", nombre: "feat_exportar", commits: 2 },
  { x1: 1000, x2: 1300, desde: 720, y: 815, color: "#12563a", nombre: "ajuste_estados", commits: 2, halo: true },
];

const HASHES = ["a3f9c1e", "7be02d4", "c81f5a0", "5d9e3b7", "e24a6c8", "09bd71f", "3fc8a25", "b6710de"];

function commitsDe(r: Rama) {
  const ini = r.x1 + 100;
  const fin = r.x2 - 100;
  const paso = (fin - ini) / (r.commits + 1);
  return Array.from({ length: r.commits }, (_, i) => ini + paso * (i + 1));
}

// Retraso de la animación de entrada según la posición a lo largo del gráfico (0 a 1600),
// para que todo aparezca como una ola de izquierda a derecha.
const retraso = (x: number, base = 0.2) => `${(base + (Math.max(0, Math.min(x, 1600)) / 1600) * 1.5).toFixed(2)}s`;

function Grafico({ vertical }: { vertical: boolean }) {
  // En vertical se intercambian los ejes: lo que era x (a lo largo) pasa a ser y.
  const P = (x: number, y: number) => (vertical ? `${y} ${x}` : `${x} ${y}`);
  const cx = (x: number, y: number) => (vertical ? y : x);
  const cy = (x: number, y: number) => (vertical ? x : y);

  const trayecto = (r: Rama) =>
    `M${P(r.x1, r.desde)} C${P(r.x1 + 50, r.desde)} ${P(r.x1 + 50, r.y)} ${P(r.x1 + 100, r.y)} ` +
    `${vertical ? "V" : "H"}${r.x2 - 100} ` +
    `C${P(r.x2 - 50, r.y)} ${P(r.x2 - 50, r.desde)} ${P(r.x2, r.desde)}`;

  const nodosPrincipal = Array.from({ length: 12 }, (_, i) => 40 + i * 140);
  let h = 0;

  // Etiqueta de texto: en horizontal va sobre la rama; en vertical, a su derecha.
  const etiqueta = (x: number, y: number, ancho: number, color: string, texto: string, dx = 0, dy = 0) => {
    const rx = vertical ? cx(x, y) + 12 + dx : x + dx;
    const ry = vertical ? cy(x, y) - 10 + dy : y + dy;
    return (
      <g
        fontFamily="ui-monospace, Consolas, monospace"
        fontSize="12.5"
        className="fondo-aparece"
        style={{ animationDelay: retraso(x, 1) }}
      >
        <rect x={rx} y={ry} width={ancho} height="21" fill="#f4f6f7" stroke={color} strokeOpacity="0.5" />
        <text x={rx + 9} y={ry + 15} fill={color} fillOpacity="0.85">
          {texto}
        </text>
      </g>
    );
  };

  const visibilidad = vertical ? "md:hidden" : "hidden md:block";
  const caja = vertical ? "0 0 900 1600" : "0 0 1600 900";

  return (
    <>
      {/* Capa animada, aparte del dibujo fijo: solo unos pocos trazos cortos que "viajan" por las ramas,
          como commits en movimiento. Al estar en su propia capa, el dibujo fijo no se vuelve a pintar. */}
      <svg
        aria-hidden="true"
        className={`pulsos pointer-events-none absolute inset-0 h-full w-full transform-gpu ${visibilidad}`}
        viewBox={caja}
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <path
          d={vertical ? `M${PRINCIPAL} -20 V1620` : `M-20 ${PRINCIPAL} H1620`}
          pathLength="100"
          className="pulso-rama"
          stroke={SLATE}
          strokeOpacity="0.6"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray="3 47"
          style={{ animationDuration: "14s", animationDelay: "-3s" }}
        />
        {RAMAS.map((r, i) => (
          <path
            key={`p-${r.nombre}`}
            d={trayecto(r)}
            pathLength="100"
            className="pulso-rama"
            stroke={r.color}
            strokeOpacity="0.6"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray="8 92"
            style={{ animationDuration: `${7 + (i % 4) * 1.5}s`, animationDelay: `-${(i * 2.3).toFixed(1)}s` }}
          />
        ))}
      </svg>

      <svg
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 h-full w-full ${visibilidad}`}
        viewBox={caja}
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        {/* línea principal */}
        <path
          d={vertical ? `M${PRINCIPAL} -20 V1620` : `M-20 ${PRINCIPAL} H1620`}
          pathLength="100"
          className="fondo-trazo"
          stroke={SLATE}
          strokeOpacity="0.32"
          strokeWidth="3"
          style={{ animationDuration: "2.2s" }}
        />

        {/* ramas que salen y se unen */}
        {RAMAS.map((r) => (
          <path
            key={r.nombre}
            d={trayecto(r)}
            pathLength="100"
            className="fondo-trazo"
            stroke={r.color}
            strokeOpacity="0.32"
            strokeWidth="2.5"
            strokeLinecap="round"
            style={{ animationDelay: retraso(r.x1) }}
          />
        ))}

        {/* commits de la línea principal */}
        {nodosPrincipal.map((x) => (
          <circle
            key={x}
            cx={cx(x, PRINCIPAL)}
            cy={cy(x, PRINCIPAL)}
            r="6.5"
            fill="#f4f6f7"
            stroke={SLATE}
            strokeOpacity="0.5"
            strokeWidth="2.5"
            className="fondo-nodo"
            style={{ animationDelay: retraso(x, 0.4) }}
          />
        ))}

        {RAMAS.map((r) => (
          <g key={`c-${r.nombre}`}>
            {/* salida y unión (merge) */}
            <circle
              cx={cx(r.x1, r.desde)}
              cy={cy(r.x1, r.desde)}
              r="6.5"
              fill="#f4f6f7"
              stroke={r.color}
              strokeOpacity="0.55"
              strokeWidth="2.5"
              className="fondo-nodo"
              style={{ animationDelay: retraso(r.x1, 0.4) }}
            />
            {r.halo && (
              <circle
                cx={cx(r.x2, r.desde)}
                cy={cy(r.x2, r.desde)}
                r="8"
                stroke={r.color}
                strokeWidth="2"
                className="fondo-halo"
                style={{ animationDelay: `${(2.6 + (r.x2 % 7) * 0.4).toFixed(1)}s` }}
              />
            )}
            <circle
              cx={cx(r.x2, r.desde)}
              cy={cy(r.x2, r.desde)}
              r="8"
              fill={r.color}
              fillOpacity="0.4"
              stroke="#f4f6f7"
              strokeWidth="2"
              className="fondo-nodo"
              style={{ animationDelay: retraso(r.x2, 0.6) }}
            />

            {/* commits de la rama */}
            {commitsDe(r).map((x) => (
              <circle
                key={x}
                cx={cx(x, r.y)}
                cy={cy(x, r.y)}
                r="6.5"
                fill="#f4f6f7"
                stroke={r.color}
                strokeOpacity="0.55"
                strokeWidth="2.5"
                className="fondo-nodo"
                style={{ animationDelay: retraso(x, 0.5) }}
              />
            ))}

            {/* nombre de la rama */}
            {vertical
              ? etiqueta(r.x1 + 108, r.y, r.nombre.length * 7.6 + 18, r.color, r.nombre, 0, -6)
              : etiqueta(r.x1 + 108, r.y - 32, r.nombre.length * 7.6 + 18, r.color, r.nombre, 0, 0)}

            {/* códigos de commit */}
            {commitsDe(r)
              .slice(0, r.commits >= 3 && !r.sinCodigos ? 2 : 0)
              .map((x) => (
                <text
                  key={`h-${x}`}
                  x={vertical ? cx(x, r.y) + 14 : x - 25}
                  y={vertical ? cy(x, r.y) + 4 : r.y + 26}
                  fill={SLATE}
                  fillOpacity="0.55"
                  fontSize="11"
                  fontFamily="ui-monospace, Consolas, monospace"
                  className="fondo-aparece"
                  style={{ animationDelay: retraso(x, 1.2) }}
                >
                  {HASHES[h++ % HASHES.length]}
                </text>
              ))}
          </g>
        ))}

        {/* etiqueta de versión en la línea principal */}
        {vertical ? etiqueta(1370, PRINCIPAL, 82, "#12563a", "v2026.12", 0, 0) : etiqueta(1370, 418, 82, "#12563a", "v2026.12")}
      </svg>
    </>
  );
}

export function FondoRamas() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <Grafico vertical={false} />
      <Grafico vertical />
    </div>
  );
}
