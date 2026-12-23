import { crearClienteServidor } from "@/lib/supabase/servidor";

export const runtime = "nodejs";

// Devuelve la imagen de UNA captura guardada, para mostrar su miniatura en el asistente.
// Solo administradores (lo mismo que exige la base de datos).
export async function GET(req: Request) {
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id)) return new Response("Captura no válida", { status: 400 });

  const supabase = await crearClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Sin sesión", { status: 401 });

  const { data } = await supabase.from("despliegue_capturas").select("tipo, base64").eq("id", id).maybeSingle();
  if (!data) return new Response("No encontrada", { status: 404 });

  return new Response(new Uint8Array(Buffer.from(String(data.base64), "base64")), {
    headers: {
      "Content-Type": String(data.tipo),
      // Una captura no cambia: se puede guardar en el navegador un rato, pero solo en el privado de quien la ve.
      "Cache-Control": "private, max-age=300",
    },
  });
}
