# Registro de ramas

App interna para reemplazar el Excel "Ramas GIT 2026" (registro de ramas de GitLab). Se publica en Vercel y usa Supabase. Interfaz en **español**, con tono corporativo y serio.

## Qué resuelve
- Registrar cada rama con el **motivo** por el que se creó (lo que GitLab no guarda), quién la pidió y quién la tiene a cargo.
- Traer las ramas automáticamente desde GitLab (la dirección y el grupo están en `.env.local`: `GITLAB_URL`; accesible desde internet, la API pide token). **No escribir en el código ni en la documentación la dirección de GitLab ni el nombre de la rama de producción**: salen de `GITLAB_URL` y `GITLAB_RAMA_PRODUCCION` (el repositorio se publica en GitHub).
- Saber qué rama ya se desplegó y cuál se desplegará próximamente.

## Flujo de estados (ambientes: QA1, QA2, Producción)
`creada → en_qa1 → en_qa2 → lista_produccion → en_produccion` (más `archivada`).
Labels en [src/lib/tipos.ts](src/lib/tipos.ts).

## Roles (aplicados con RLS en Supabase, no solo en la interfaz)
- **lector:** solo ve. Es el rol por defecto al registrarse.
- **editor:** registra ramas y cambia el estado de las suyas (creadas por él o donde es encargado).
- **administrador:** todo, más usuarios y despliegues.

## Stack
Next.js 16 (App Router, Turbopack), React 19, Tailwind 4, Supabase (`@supabase/ssr`), Node 24.
**Next 16 tiene cambios:** `middleware` ahora se llama `proxy` ([src/proxy.ts](src/proxy.ts)), `cookies()` y `searchParams` son asíncronos. Antes de tocar APIs de Next, leer `node_modules/next/dist/docs/`.

## Estructura
- [supabase/schema.sql](supabase/schema.sql): tablas, roles, RLS y los 6 proyectos iniciales. Se ejecuta a mano en el SQL Editor de Supabase.
- [scripts/importar-excel.mjs](scripts/importar-excel.mjs): importa el Excel. `--simular` para revisar sin escribir.
- `src/app/(app)/`: pantallas con sesión (Resumen, Ramas, Registrar rama, Usuarios).
- `src/app/entrar`, `src/app/auth/`: login por enlace al correo.
- `src/lib/supabase/`: clientes de servidor y navegador. [src/lib/sesion.ts](src/lib/sesion.ts): perfil y permisos.

## Diseño (rehecho con `awesome-claude-skills`)
Tema oficial **Modern Minimalist** de `theme-factory`: Charcoal `#36454f`, Slate `#708090`, Light Gray `#d3d3d3`, blanco; fuente DejaVu Sans (pila con Verdana de respaldo, sin descarga). Tokens y clases compartidas (`.panel`, `.campo`, `.boton`, `.titulo-pagina`) en [src/app/globals.css](src/app/globals.css). Slate sobre blanco no llega a AA para texto chico: solo se usa en bordes; el texto secundario usa `--color-suave`. Los estados llevan color **y** texto. Regla de `artifacts-builder`: evitar layouts todos centrados, degradados morados, esquinas todas redondeadas, fuente Inter.

## Estado actual
**Hecho:** esquema SQL, login, Resumen, lista de Ramas con filtros y cambio de estado, registrar rama (manual), usuarios y roles, importador del Excel. `npx tsc --noEmit` pasa.
**No probado en ejecución:** las tablas aún no estaban creadas en Supabase.

## Pendiente
1. Ejecutar `supabase/schema.sql` en Supabase y configurar en Auth → URL Configuration: Site URL `http://localhost:3000` y redirect `http://localhost:3000/auth/callback`.
2. Entrar una vez y subirse a administrador: `update perfiles set rol='administrador' where email='...';`
3. Importar el Excel (`node --env-file=.env.local scripts/importar-excel.mjs "<ruta>"`). Ya se simuló: 124 ramas, 6 proyectos, 12 personas normalizadas.
4. **Decisión del usuario:** en el Excel "Desplegada" (19 ramas) es ambiguo. Hoy el importador lo manda a `en_qa2` (constante `ESTADOS` en el script). Las 28 ramas sin estado entran como `creada`. Confirmar ambas cosas.
5. Pantalla **Despliegues** construida (`/despliegues`, **sin probar en la app**): ramas en `lista_produccion` sin fecha → se eligen y se les asigna fecha (crea o reutiliza un despliegue `planificado` de producción en esa fecha); próximos despliegues con cambiar fecha, quitar rama, cancelar, "Marcar como desplegado" (ramas → `en_produccion` + historial) y "Copiar como texto". Solo administradores planifican (RLS). Al cambiar una rama a "Lista para producción" el administrador ve un modal que pide la fecha (`ModalFechaDespliegue`); el editor recibe un aviso de que un administrador la asignará. Solo se planifica producción (QA1/QA2 no).
6. **Sincronización con GitLab:** construida (token `read_api`, rol Reporter, en `.env.local`). [src/lib/gitlab.ts](src/lib/gitlab.ts) (solo servidor), acciones en `src/app/(app)/gitlab/acciones.ts`: `sincronizarGitlab` (admin; marca `existe_en_gitlab` y `mergeada_a_produccion` comparando contra `GITLAB_RAMA_PRODUCCION`, no cambia estados), `ramasDeProyecto` (sugerencias del formulario). Bandeja `/ramas/por-documentar`. Se ignoran la rama por defecto y las protegidas. **Sin probar en la app** (la API sí se probó con el token). Pendiente: proyectos de GitLab sin registrar en `proyectos` (el grupo tiene 13, solo 6 están).
7. ~~Rediseñar la interfaz con `awesome-claude-skills`~~ Hecho (tema Modern Minimalist). Falta verificarlo visualmente con `webapp-testing` cuando Supabase esté conectado.
8. Publicar en Vercel con las mismas variables de entorno.

## Skill / plugin que el usuario quiere usar
`awesome-claude-skills@agents-skills-plugins` v1.0.0, instalado en `C:\Users\Usuario\.claude\plugins\cache\agents-skills-plugins\awesome-claude-skills\1.0.0\`. En la sesión anterior `/reload-plugins` reportó 0 skills, así que no se cargó. Ese plugin **no tiene una skill de "UX de frontend"**: trae `artifacts-builder`, `theme-factory` (10 temas), `webapp-testing` (Playwright) y muchas automatizaciones de Composio. Del plugin solo se aplicó la advertencia de evitar el aspecto genérico de IA. **No se usaron los temas de `theme-factory`:** la paleta actual es propia; si se quiere el tema oficial "Modern Minimalist", leer su archivo en `themes/` y alinear los tokens de `globals.css`. Usar `webapp-testing` para verificar las pantallas con capturas cuando Supabase esté conectado.

## Seguridad
- `.env.local` (ignorado por git) tiene las claves de Supabase. Ver [.env.example](.env.example) para las variables.
- La clave secreta de Supabase se pegó en un chat: **regenerarla** (Settings → API Keys) tras las pruebas y usar la nueva en Vercel.
- Nunca poner `SUPABASE_SERVICE_ROLE_KEY` ni `GITLAB_TOKEN` con prefijo `NEXT_PUBLIC_`.
- La clave secreta de Supabase rechaza peticiones con aspecto de navegador (p. ej. `Invoke-WebRequest`); probar con Node.

## Notas de entorno (Windows)
- Usar PowerShell, no Bash: Bash es muy lento en este equipo.
- En PowerShell 5.1, `Set-Content -Encoding utf8` agrega BOM y rompe `.env.local`; escribir con `[System.IO.File]::WriteAllText` y `UTF8Encoding($false)`.
- El texto con acentos del Excel se ve corrupto en la consola, pero el archivo está bien.
