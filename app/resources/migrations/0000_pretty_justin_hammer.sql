CREATE TABLE "categorias" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(80) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clientes" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(150) NOT NULL,
	"cedula" varchar(30),
	"celular" varchar(30),
	"ruc" varchar(30),
	"activo" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "compras" (
	"id" serial PRIMARY KEY NOT NULL,
	"producto_id" integer NOT NULL,
	"proveedor_id" integer NOT NULL,
	"fecha" date NOT NULL,
	"cantidad" integer NOT NULL,
	"cantidad_disponible" integer NOT NULL,
	"precio_compra" numeric(12, 2) NOT NULL,
	"garantia_proveedor" integer,
	"factura" varchar(100)
);
--> statement-breakpoint
CREATE TABLE "items_venta" (
	"id" serial PRIMARY KEY NOT NULL,
	"venta_id" integer NOT NULL,
	"producto_id" integer NOT NULL,
	"compra_id" integer NOT NULL,
	"cantidad" integer NOT NULL,
	"precio_base" numeric(12, 2) NOT NULL,
	"precio_unitario" numeric(12, 2) NOT NULL,
	"garantia_ofrecida" integer
);
--> statement-breakpoint
CREATE TABLE "marcas" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(80) NOT NULL,
	CONSTRAINT "marcas_nombre_unique" UNIQUE("nombre")
);
--> statement-breakpoint
CREATE TABLE "ordenes_servicio" (
	"id" serial PRIMARY KEY NOT NULL,
	"vehiculo_id" integer NOT NULL,
	"cliente_id" integer,
	"usuario_id" integer NOT NULL,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	"tipo_pago" varchar(20) NOT NULL,
	"monto_total" numeric(12, 2) NOT NULL,
	"fecha_pago_prevista" date,
	"tipo_comprobante" varchar(30),
	"kilometraje" integer,
	"proximo_mantenimiento_km" integer
);
--> statement-breakpoint
CREATE TABLE "pagos" (
	"id" serial PRIMARY KEY NOT NULL,
	"venta_id" integer,
	"orden_servicio_id" integer,
	"monto" numeric(12, 2) NOT NULL,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	"metodo_pago" varchar(30) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "productos" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(150) NOT NULL,
	"categoria_id" integer NOT NULL,
	"marca_id" integer,
	"precio_base" numeric(12, 2) NOT NULL,
	"stock" integer DEFAULT 0 NOT NULL,
	"stock_minimo" integer
);
--> statement-breakpoint
CREATE TABLE "proveedores" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(150) NOT NULL,
	"contacto" varchar(100)
);
--> statement-breakpoint
CREATE TABLE "servicios" (
	"id" serial PRIMARY KEY NOT NULL,
	"orden_id" integer NOT NULL,
	"tipo_servicio" varchar(100) NOT NULL,
	"monto" numeric(12, 2) NOT NULL,
	"tipo_servicio_id" integer,
	"cantidad_ruedas" integer,
	"monto_base" numeric(12, 2),
	"detalle" varchar(255)
);
--> statement-breakpoint
CREATE TABLE "tipos_servicio" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(100) NOT NULL,
	"monto_base" numeric(12, 2),
	"requiere_ruedas" boolean DEFAULT false NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"es_mantenimiento" boolean DEFAULT false NOT NULL,
	CONSTRAINT "tipos_servicio_nombre_unique" UNIQUE("nombre")
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" varchar(100) NOT NULL,
	"usuario_login" varchar(50) NOT NULL,
	"contrasena" varchar(255) NOT NULL,
	"rol" varchar(20) NOT NULL,
	CONSTRAINT "usuarios_usuario_login_unique" UNIQUE("usuario_login")
);
--> statement-breakpoint
CREATE TABLE "vehiculos" (
	"id" serial PRIMARY KEY NOT NULL,
	"cliente_id" integer,
	"marca" varchar(80),
	"chapa" varchar(30),
	"color" varchar(40)
);
--> statement-breakpoint
CREATE TABLE "ventas" (
	"id" serial PRIMARY KEY NOT NULL,
	"cliente_id" integer,
	"usuario_id" integer NOT NULL,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	"monto_total" numeric(12, 2) NOT NULL,
	"tipo_comprobante" varchar(30),
	"metodo_pago" varchar(30) NOT NULL,
	"tipo_pago" varchar(20) NOT NULL,
	"fecha_pago_prevista" date
);
--> statement-breakpoint
ALTER TABLE "compras" ADD CONSTRAINT "compras_producto_id_productos_id_fk" FOREIGN KEY ("producto_id") REFERENCES "public"."productos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compras" ADD CONSTRAINT "compras_proveedor_id_proveedores_id_fk" FOREIGN KEY ("proveedor_id") REFERENCES "public"."proveedores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items_venta" ADD CONSTRAINT "items_venta_venta_id_ventas_id_fk" FOREIGN KEY ("venta_id") REFERENCES "public"."ventas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items_venta" ADD CONSTRAINT "items_venta_producto_id_productos_id_fk" FOREIGN KEY ("producto_id") REFERENCES "public"."productos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items_venta" ADD CONSTRAINT "items_venta_compra_id_compras_id_fk" FOREIGN KEY ("compra_id") REFERENCES "public"."compras"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordenes_servicio" ADD CONSTRAINT "ordenes_servicio_vehiculo_id_vehiculos_id_fk" FOREIGN KEY ("vehiculo_id") REFERENCES "public"."vehiculos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordenes_servicio" ADD CONSTRAINT "ordenes_servicio_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordenes_servicio" ADD CONSTRAINT "ordenes_servicio_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_venta_id_ventas_id_fk" FOREIGN KEY ("venta_id") REFERENCES "public"."ventas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_orden_servicio_id_ordenes_servicio_id_fk" FOREIGN KEY ("orden_servicio_id") REFERENCES "public"."ordenes_servicio"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "productos" ADD CONSTRAINT "productos_categoria_id_categorias_id_fk" FOREIGN KEY ("categoria_id") REFERENCES "public"."categorias"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "productos" ADD CONSTRAINT "productos_marca_id_marcas_id_fk" FOREIGN KEY ("marca_id") REFERENCES "public"."marcas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "servicios" ADD CONSTRAINT "servicios_orden_id_ordenes_servicio_id_fk" FOREIGN KEY ("orden_id") REFERENCES "public"."ordenes_servicio"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "servicios" ADD CONSTRAINT "servicios_tipo_servicio_id_tipos_servicio_id_fk" FOREIGN KEY ("tipo_servicio_id") REFERENCES "public"."tipos_servicio"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehiculos" ADD CONSTRAINT "vehiculos_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;