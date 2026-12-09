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

  // Microsoft avisa el motivo en la dirección. AADSTS65004 = la persona no dio (o no puede dar) permiso.
  const motivo = searchParams.get("error_description") ?? "";
  const tipo = /AADSTS65004|AADSTS65001|AADSTS90094/.test(motivo) ? "permiso" : "enlace";
  return NextResponse.redirect(`${origin}/entrar?error=${tipo}`);
}
