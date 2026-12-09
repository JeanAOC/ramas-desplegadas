"use client";

import { useState } from "react";
import { cambiarMiNombre } from "@/app/(app)/perfil/acciones";
import { useAvisos } from "@/components/Avisos";

export function FormularioPerfil({
  nombre,
  email,
  rol,
  descripcionRol,
  creado,
}: {
  nombre: string;
  email: string;
  rol: string;
  descripcionRol: string;
  creado: string | null;
}) {
  const { ejecutar } = useAvisos();
  const [valor, setValor] = useState(nombre);
  const sinCambios = valor.trim().replace(/\s+/g, " ") === nombre;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void ejecutar({
          cargando: "Guardando tu nombre…",
          exito: "Nombre actualizado",
          fallo: "No se pudo guardar",
          accion: () => cambiarMiNombre(valor),
        });
      }}
      className="panel mt-6 max-w-2xl space-y-5 p-6"
    >
      <div>
        <label htmlFor="nombre" className="etiqueta-campo">Nombre</label>
        <input
          id="nombre"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          required
          minLength={2}
          maxLength={80}
          autoComplete="name"
          className="campo mt-1"
        />
        <p className="mt-1 text-xs text-suave">
          Es el nombre que verán los demás en la app. Las ramas que ya registraste conservan el nombre con
          el que se crearon.
        </p>
      </div>

      <div>
        <label htmlFor="correo" className="etiqueta-campo">Correo</label>
        <input id="correo" value={email} readOnly disabled className="campo mt-1 bg-fondo" />
        <p className="mt-1 text-xs text-suave">
          Viene de tu cuenta de la empresa en Microsoft y no se puede cambiar desde aquí.
        </p>
      </div>

      <div>
        <p className="etiqueta-campo">Rol</p>
        <p className="mt-1 font-bold">{rol}</p>
        <p className="text-xs text-suave">{descripcionRol} Solo un administrador puede cambiarlo.</p>
      </div>

      {creado && (
        <div>
          <p className="etiqueta-campo">Cuenta creada</p>
          <p className="mt-1">{creado}</p>
        </div>
      )}

      <div className="border-t border-borde-suave pt-5">
        <button disabled={sinCambios} className="boton px-5">
          Guardar cambios
        </button>
        {sinCambios && <span className="ml-3 text-xs text-suave">Cambia el nombre para poder guardar.</span>}
      </div>
    </form>
  );
}
