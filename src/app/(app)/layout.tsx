import { cookies } from "next/headers";
import { perfilActual, esAdmin } from "@/lib/sesion";
import { ROLES } from "@/lib/tipos";
import { Cascaron } from "@/components/Cascaron";
import type { EnlaceNav } from "@/components/iconos";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const perfil = await perfilActual();
  const rol = ROLES.find((r) => r.valor === perfil.rol)?.etiqueta;
  const iniciales = perfil.nombre
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  // Cómo se dejó el menú la última vez (se guarda en una cookie desde el navegador).
  const compacto = (await cookies()).get("menu")?.value === "compacto";

  const enlaces: EnlaceNav[] = [
    { href: "/", texto: "Resumen", icono: "inicio" },
    { href: "/ramas", texto: "Ramas", icono: "ramas" },
    { href: "/despliegues", texto: "Despliegues", icono: "despliegues" },
    { href: "/ramas/por-documentar", texto: "Por documentar", icono: "documentar" },
    ...(esAdmin(perfil)
      ? ([{ href: "/usuarios", texto: "Usuarios y roles", icono: "usuarios" }] as EnlaceNav[])
      : []),
  ];

  return (
    <Cascaron
      enlaces={enlaces}
      nombre={perfil.nombre}
      email={perfil.email}
      rol={rol}
      iniciales={iniciales}
      compactoInicial={compacto}
    >
      {children}
    </Cascaron>
  );
}
