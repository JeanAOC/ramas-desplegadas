import { NextResponse, type NextRequest } from "next/server";
import { crearClienteServidor } from "@/lib/supabase/servidor";

// Destino al que Microsoft (vía Supabase) devuelve a la persona después de iniciar sesión.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const codigo = searchParams.get("code");

  if (codigo) {
    const supabase = await crearClienteServidor();
    const { error } = await supabase.auth.exchangeCodeForSession(codigo);
    if (!error) return NextResponse.redirect(`${origin}/`);
  }

  // El motivo llega en la dirección (lo manda Microsoft o Supabase).
  //  - AADSTS65004/65001/90094: la persona no dio (o no puede dar) permiso.
  //  - "user profile" / "email": Microsoft dejó entrar pero no entregó el perfil o el correo.
  const motivo = searchParams.get("error_description") ?? "";
  const tipo = /AADSTS65004|AADSTS65001|AADSTS90094/.test(motivo)
    ? "permiso"
    : /user profile|email/i.test(motivo)
      ? "perfil"
      : "enlace";
  const destino = new URL("/entrar", origin);
  destino.searchParams.set("error", tipo);
  // Texto corto del motivo, solo para mostrarlo (la página lo pinta como texto, nunca como HTML).
  if (motivo) destino.searchParams.set("detalle", motivo.slice(0, 160));
  return NextResponse.redirect(destino);
}
