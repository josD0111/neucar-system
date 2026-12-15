// src/renderer/src/api/creditos.ts
//
// Cliente del módulo de Saldo de Cliente y Créditos Vencidos (ver
// src/main/api/routes/clientes.ts, rutas /:id/saldo, /:id/saldo-pdf y
// /creditos-vencidos — HU-10.2, HU-11, HU-12).

import { API_URL, visualizarPdf, apiFetch } from './client'
import type { CreditoVencido, SaldoCliente } from './types'

export const creditosApi = {
  // Saldo pendiente y detalle de deudas de un cliente (HU-11).
  saldoCliente: (token: string | null, clienteId: number) =>
    apiFetch<SaldoCliente>(`/api/clientes/${clienteId}/saldo`, { token }),

  // Listado global de créditos vencidos (HU-10.2).
  creditosVencidos: (token: string | null) =>
    apiFetch<CreditoVencido[]>('/api/clientes/creditos-vencidos', { token }),

  // Muestra el comprobante de saldo en PDF con el visor integrado de
  // Electron (HU-12). Migrado en Sprint 5, punto 1, desde el mecanismo de
  // archivo temporal + lector externo (ver visualizarPdf en api/client.ts).
  // Este PDF es el más sensible de los tres migrados: el dueño lo imprime
  // para que el cliente lo firme como constancia de deuda — se migró
  // último, después de validar comprobante de venta (ventasApi), por eso.
  abrirComprobanteSaldo: (token: string | null, clienteId: number) =>
    visualizarPdf(
      `${API_URL}/api/clientes/${clienteId}/saldo-pdf`,
      `Comprobante de saldo — cliente #${clienteId}`,
      token
    )
}
