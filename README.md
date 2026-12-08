# Mi lista de compras

PWA de lista de la compra compartida para la familia. Cualquiera de la casa añade productos y quien va al supermercado los marca a medida que los coge, con los cambios en tiempo real en todos los móviles.

La uso en mi casa a diario. El registro es solo por invitación, así que no hay demo pública.

## Qué hace

- **Lista compartida en tiempo real**, agrupada por pasillo (categoría) o por supermercado, con el logo de cada cadena.
- **Marcar como cogido**: el producto baja tachado al final y se ven los totales *pendiente* y *cogido* en euros.
- **Ciclo de compra automático**: empieza con el primer producto cogido y se cierra al pulsar *Finalizar* o a las 12 horas. Lo no comprado se queda para la próxima.
- **Aviso de duplicados**: si alguien añade algo que ya está en la lista, propone sumar la cantidad.
- **Catálogo** con fotos, unidades y precio por casa. Los productos nuevos que crea un miembro quedan como *provisionales* hasta que el responsable los aprueba.
- **Listas de comprobación reutilizables** (por ejemplo, lo que hay que llevar a una parrillada).
- **Funciona sin conexión**: la lista se ve y se puede marcar sin señal en el supermercado; los cambios se envían al volver la conexión.
- **Invitaciones por QR** de un solo uso, que caducan a las 48 horas. Varias casas usan la app, aisladas entre sí.
- Fotos de producto con editor (recortar y girar) y compresión a WebP antes de subirlas.

## Stack

React 19 · Vite · Tailwind CSS 4 · React Router · TanStack Query (caché persistida en IndexedDB) · Supabase (Postgres, Auth, Storage, Realtime, Edge Functions y pg_cron) · vite-plugin-pwa · Netlify · GitHub Actions.

## Seguridad

- **Toda regla de permisos está en la base de datos**: RLS en todas las tablas, cerrada por defecto, y funciones `security definer` que validan casa y rol. El frontend solo oculta botones.
- Autoría y casa de cada fila se rellenan con triggers a partir del usuario autenticado; nunca vienen del cliente.
- Registro público desactivado: las altas solo pasan por la Edge Function `aceptar-invitacion`, que guarda el hash del token (nunca el token en claro) y lo reclama de forma atómica.
- Fotos en un bucket privado, servidas con URLs firmadas.
- Cabeceras de seguridad (CSP, HSTS…) en [`public/_headers`](public/_headers).

## Estructura

```
src/
  App.jsx        proveedores: router, caché persistida y sesión
  Core.jsx       rutas y layout; importa todos los componentes
  components/    lista, catálogo, aprobaciones, ajustes, invitaciones, editor de fotos…
  lib/           Supabase, caché, imágenes, formato (€), supermercados
supabase/
  migrations/    esquema, RLS, RPC, storage, realtime y cron
  functions/     aceptar-invitacion
.github/workflows/keepalive.yml   evita que Supabase gratis pause el proyecto
```

## Puesta en marcha

```bash
npm install
cp .env.example .env.local   # VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
npm run dev                  # http://localhost:5173
npm run dev:movil            # para probarla desde el móvil en la misma red
```

Base de datos: aplica las migraciones de `supabase/migrations` en orden y despliega la función con `supabase functions deploy aceptar-invitacion`. En Supabase Auth, desactiva *Allow new users to sign up*.

El diseño completo (modelo de datos, RPC, políticas y decisiones) está en [CLAUDE.md](CLAUDE.md).
