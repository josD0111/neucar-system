// src/main/api/routes/proveedores.ts
//
// CRUD de Proveedores (HU-14, HU-15). Sin pantalla previa en el prototipo.
// Los nombres no se pueden repetir, sin distinguir mayúsculas (regla del
// dueño, ver services/nombres.ts).

import { Router } from "express";
import { eq } from "drizzle-orm";
import * as schema from "../../db/schema";
import type { Db } from "../server";
import { sendOk, sendBadRequest, sendNotFound } from "../response";
import { hayNombreRepetido, limpiarNombre } from "../../services/nombres";

const MAX_NOMBRE = 150;

// Nombre limpio, o null si falta o es demasiado largo.
function leerNombre(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const t = limpiarNombre(valor);
  return t !== "" && t.length <= MAX_NOMBRE ? t : null;
}

export function proveedoresRouter(db: Db): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const rows = await db.select().from(schema.proveedores);
    sendOk(res, rows);
  });

  router.post("/", async (req, res) => {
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

  router.patch("/:id", async (req, res) => {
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

  return router;
}