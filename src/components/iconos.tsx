// Íconos de línea para el menú (se dibujan con el color del texto, así se ven en claro y en oscuro).
export type IconoNombre = "inicio" | "ramas" | "despliegues" | "documentar" | "usuarios";

export type EnlaceNav = { href: string; texto: string; icono: IconoNombre };

const trazos: Record<IconoNombre, React.ReactNode> = {
  inicio: <path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10" />,
  ramas: (
    <>
      <circle cx="6" cy="5" r="2.2" />
      <circle cx="6" cy="19" r="2.2" />
      <circle cx="18" cy="8" r="2.2" />
      <path d="M6 7.2v9.6M18 10.2c0 4-6 3-11 6" />
    </>
  ),
  despliegues: <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />,
  documentar: <path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" />,
  usuarios: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M16 14.3c3 .2 5 2.2 5 5.2" />
    </>
  ),
};

export function Icono({ nombre, tamano = 20 }: { nombre: IconoNombre; tamano?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={tamano}
      height={tamano}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      {trazos[nombre]}
    </svg>
  );
}
