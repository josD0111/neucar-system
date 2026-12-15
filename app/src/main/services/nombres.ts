// src/main/services/nombres.ts
//
// Regla del dueño (Sprint 4): en las validaciones de texto, mayúsculas y
// minúsculas son lo mismo ("Pirelli" = "pirelli"), y los espacios de más no
// cuentan. Un solo lugar para esa regla, compartido por Marcas, Categorías y
// Proveedores.
//
// La comparación se hace en JS y no con lower() de Postgres: lower() depende
// del locale de la base y puede no pasar a minúscula letras como la Ñ o las
// tildes (mismo criterio ya aplicado en tiposServicio).

// Nombre listo para guardar: Unicode normalizado, sin espacios en los
// extremos y con los espacios repetidos colapsados.
export function limpiarNombre(valor: string): string {
  return valor.normalize("NFC").trim().replace(/\s+/g, " ");
}

// Clave de comparación: el nombre limpio, en minúsculas.
export function claveNombre(valor: string): string {
  return limpiarNombre(valor).toLowerCase();
}

// ¿Hay en `existentes` otro registro (distinto de `exceptoId`) con el mismo
// nombre, sin distinguir mayúsculas ni espacios sobrantes?
export function hayNombreRepetido(
  existentes: { id: number; nombre: string }[],
  nombre: string,
  exceptoId?: number,
): boolean {
  const clave = claveNombre(nombre);
  return existentes.some((f) => f.id !== exceptoId && claveNombre(f.nombre) === clave);
}