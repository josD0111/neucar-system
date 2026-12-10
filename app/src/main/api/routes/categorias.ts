// src/main/api/routes/categorias.ts
//
// CRUD de Categorías (HU-01.1). El Administrador gestiona libremente las
// categorías; no existe una lista fija. Se usan para filtrar productos.
// Los nombres no se pueden repetir, sin distinguir mayúsculas (regla del
// dueño, ver services/nombres.ts).
//
// Permisos (corregido 06/12/2026, ver desiciones-alcance.md, sección 7.15):
// este router no exigía sesión en ninguna ruta, ni siquiera en las de
// escritura. Mismo criterio ya aplicado en marcas.ts, que gestiona el mismo
// tipo de catálogo libre: todas las rutas exigen sesión; listar queda
// abierto a ambos roles (StockScreen.tsx lo usa para el filtro "por
// categoría" del listado de productos, HU-02, disponible para Empleado);
// crear, editar y eliminar quedan reservados a Administrador, como pide
// HU-01.1 ("Como Administrador, quiero crear, editar y eliminar las
// categorías...").

import { Router } from "express";
import { eq } from "drizzle-orm";
import * as schema from "../../db/schema";
import type { Db } from "../server";
import { requireAuth, requireRole } from "../middleware/auth";
import { sendOk, sendBadRequest, sendNotFound } from "../response";
import { hayNombreRepetido, limpiarNombre } from "../../services/nombres";

const MAX_NOMBRE = 80;

interface PgError {
  code?: string;
  cause?: { code?: string };
}

// Drizzle envuelve el error real de Postgres/PGlite en un DrizzleQueryError:
// el código de error (ej. "23503" = violación de FK) queda en `err.cause.code`,
// no en `err.code` directamente. Se verifica en ambos lugares por las dudas.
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

export function categoriasRouter(db: Db): Router {
  const router = Router();

  router.use(requireAuth);

  router.get("/", async (_req, res) => {
    const rows = await db.select().from(schema.categorias);
    sendOk(res, rows);
  });

  router.post("/", requireRole("Administrador"), async (req, res) => {
    const nombre = leerNombre((req.body ?? {}).nombre);
    if (nombre === null) {
      sendBadRequest(
        res,
        `El nombre de la categoría es obligatorio (máximo ${MAX_NOMBRE} caracteres).`,
      );
      return;
    }
    const existentes = await db.select().from(schema.categorias);
    if (hayNombreRepetido(existentes, nombre)) {
      sendBadRequest(res, `Ya existe una categoría llamada «${nombre}».`);
      return;
    }
    const [row] = await db.insert(schema.categorias).values({ nombre }).returning();
    sendOk(res, row, 201);
  });

  router.patch("/:id", requireRole("Administrador"), async (req, res) => {
    const id = Number(req.params.id);
    const nombre = leerNombre((req.body ?? {}).nombre);
    if (nombre === null) {
      sendBadRequest(
        res,
        `El nombre de la categoría es obligatorio (máximo ${MAX_NOMBRE} caracteres).`,
      );
      return;
    }
    const existentes = await db.select().from(schema.categorias);
    if (hayNombreRepetido(existentes, nombre, id)) {
      sendBadRequest(res, `Ya existe una categoría llamada «${nombre}».`);
      return;
    }
    const [row] = await db
      .update(schema.categorias)
      .set({ nombre })
      .where(eq(schema.categorias.id, id))
      .returning();
    if (!row) {
      sendNotFound(res, "Categoría no encontrada.");
      return;
    }
    sendOk(res, row);
  });

  router.delete("/:id", requireRole("Administrador"), async (req, res) => {
    const id = Number(req.params.id);
    try {
      const [row] = await db
        .delete(schema.categorias)
        .where(eq(schema.categorias.id, id))
        .returning();
      if (!row) {
        sendNotFound(res, "Categoría no encontrada.");
        return;
      }
      sendOk(res, { id });
    } catch (err) {
      if (esViolacionFk(err)) {
        sendBadRequest(
          res,
          "No se puede eliminar: hay productos que usan esta categoría. Reasigná esos productos a otra categoría primero.",
        );
        return;
      }
      throw err;
    }
  });

  return router;
}