// Campos "Número de caso" y "Tiene plan de trabajo": los usan el formulario de registrar y el de editar.
export function CamposCaso({
  numeroCaso = "",
  tienePlan = false,
  error,
  alCambiar,
}: {
  numeroCaso?: string;
  tienePlan?: boolean;
  error?: string;
  alCambiar?: () => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-start">
      <div>
        <label htmlFor="numero_caso" className="etiqueta-campo">Número de caso</label>
        <input
          id="numero_caso"
          name="numero_caso"
          defaultValue={numeroCaso}
          maxLength={30}
          placeholder="1105455"
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "error-caso" : "ayuda-caso"}
          onChange={alCambiar}
          className="campo mt-1 font-mono"
        />
        {error ? (
          <p id="error-caso" role="alert" className="mt-1 text-xs font-bold text-peligro">{error}</p>
        ) : (
          <p id="ayuda-caso" className="mt-1 text-xs text-suave">
            El ticket que originó esta rama (por ejemplo, de JudIT).
          </p>
        )}
      </div>
      <label className="flex items-start gap-2 text-sm sm:pt-6">
        <input
          type="checkbox"
          name="tiene_plan"
          defaultChecked={tienePlan}
          onChange={alCambiar}
          className="mt-1"
        />
        <span>
          <strong>Tiene plan de trabajo</strong>
          <span className="block text-xs text-suave">Requiere el número de caso.</span>
        </span>
      </label>
    </div>
  );
}
