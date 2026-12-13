// src/main/api/routes/proveedores.ts
//
// CRUD de Proveedores (HU-14, HU-15). Sin pantalla previa en el prototipo.
// Los nombres no se pueden repetir, sin distinguir mayúsculas (regla del
// dueño, ver services/nombres.ts).
//
// Permisos (corregido 06/12/2026, ver desiciones-alcance.md, sección 7.15):
// este router no exigía sesión en ninguna ruta, ni siquiera en las de
// escritura. Mismo criterio ya aplicado en marcas.ts, que gestiona el mismo
// tipo de catálogo libre: todas las rutas exigen sesión; listar queda
// abierto a ambos roles (FormularioItemEdicion.tsx y StockScreen.tsx lo
// usan para mostrar el nombre del proveedor de cada lote, en pantallas
// donde el Empleado tiene acceso de lectura legítimo); crear, editar y eliminar
// quedan reservados a Administrador, como piden HU-14/HU-15 ("Como
// Administrador, quiero registrar proveedores...").

import { Router } from "express";
import { eq } from "drizzle-orm";
import * as schema from "../../db/schema";
import type { Db } from "../server";
import { requireAuth, requireRole } from "../middleware/auth";
import { sendOk, sendBadRequest, sendNotFound } from "../response";
import { hayNombreRepetido, limpiarNombre } from "../../services/nombres";

const MAX_NOMBRE = 150;

interface PgError {
  code?: string;
  cause?: { code?: string };
}

// Drizzle envuelve el error real de Postgres/PGlite: el código "23503"
// (violación de FK) queda en `err.cause.code`. Se mira en ambos lugares.
// Mismo criterio que routes/categorias.ts.
function esViolacionFk(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const e = err as PgError;
  return e.code === "23503" || e.cause?.code === "23503";
}

// Nombre limpio, o null si falta o es demasiado largo.
function leerNombre(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const t = limpiarNombre(valor);
  return t !== "" && t.length <= MAX_NOMBRE ? t : null;
}

export function proveedoresRouter(db: Db): Router {
  const router = Router();

  router.use(requireAuth);

  router.get("/", async (_req, res) => {
    const rows = await db.select().from(schema.proveedores);
    sendOk(res, rows);
  });

  router.post("/", requireRole("Administrador"), async (req, res) => {
    const { nombre: nombreCrudo, contacto } = req.body ?? {};
    const nombre = leerNombre(nombreCrudo);
    if (nombre === null) {
      sendBadRequest(
        res,
        `El nombre del proveedor es obligatorio (máximo ${MAX_NOMBRE} caracteres).`,
      );
      return;
    }
    const existentes = await db.select().from(schema.proveedores);
    if (hayNombreRepetido(existentes, nombre)) {
      sendBadRequest(res, `Ya existe un proveedor llamado «${nombre}».`);
      return;
    }
    const [row] = await db
      .insert(schema.proveedores)
      .values({ nombre, contacto: contacto ?? null })
      .returning();
    sendOk(res, row, 201);
  });

  router.patch("/:id", requireRole("Administrador"), async (req, res) => {
    const id = Number(req.params.id);
    const { nombre, contacto } = req.body ?? {};
    const valores: Partial<typeof schema.proveedores.$inferInsert> = {};
    if (nombre !== undefined) {
      const limpio = leerNombre(nombre);
      if (limpio === null) {
        sendBadRequest(
          res,
          `El nombre del proveedor no puede quedar vacío (máximo ${MAX_NOMBRE} caracteres).`,
        );
        return;
      }
      const existentes = await db.select().from(schema.proveedores);
      if (hayNombreRepetido(existentes, limpio, id)) {
        sendBadRequest(res, `Ya existe un proveedor llamado «${limpio}».`);
        return;
      }
      valores.nombre = limpio;
    }
    if (contacto !== undefined) valores.contacto = contacto;

    if (Object.keys(valores).length === 0) {
      sendBadRequest(res, "No se enviaron campos para actualizar.");
      return;
    }

    const [row] = await db
      .update(schema.proveedores)
      .set(valores)
      .where(eq(schema.proveedores.id, id))
      .returning();
    if (!row) {
      sendNotFound(res, "Proveedor no encontrado.");
      return;
    }
    sendOk(res, row);
  });

    router.delete("/:id", requireRole("Administrador"), async (req, res) => {
    const id = Number(req.params.id);
    try {
      const [row] = await db
        .delete(schema.proveedores)
        .where(eq(schema.proveedores.id, id))
        .returning();
      if (!row) {
        sendNotFound(res, "Proveedor no encontrado.");
        return;
      }
      sendOk(res, { id });
    } catch (err) {
      if (esViolacionFk(err)) {
        sendBadRequest(
          res,
          "No se puede eliminar: hay compras que usan este proveedor.",
        );
        return;
      }
      throw err;
    }
  });

  return router;
}