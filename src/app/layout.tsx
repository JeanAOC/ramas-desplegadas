import type { Metadata } from "next";
import "./globals.css";
import { Avisos } from "@/components/Avisos";

export const metadata: Metadata = {
  title: "Registro de ramas",
  description: "Control de ramas de GitLab y de su despliegue a QA y producción.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen antialiased">
        <Avisos>{children}</Avisos>
      </body>
    </html>
  );
}
