# Mi lista de compras — Dosier del proyecto

PWA familiar de lista de compras del supermercado. La usan los 3 miembros de una casa: cualquiera añade productos a la lista y quien va a comprar los marca a medida que los coge del estante.

## Reglas de trabajo (para Claude)

- Responde en **español**, con un tono cercano y directo.
- **JavaScript, sin TypeScript** (salvo la Edge Function, que corre en Deno).
- Trabaja **por fases** (ver al final). Termina una fase, resume lo hecho y **espera confirmación** antes de pasar a la siguiente.
- No añadas funcionalidades fuera de este documento sin preguntar.
- Código completo y listo para usar, sin fragmentos sueltos. Comenta solo lo que no sea obvio.
- **Toda regla de seguridad o de permisos se aplica en la base de datos** (RLS/RPC). Ocultar botones en el frontend es solo para la experiencia de uso, no es seguridad.
- Si algo de este documento choca con la realidad técnica, avisa y propone una alternativa antes de improvisar.

---

## Stack

| Pieza | Elección |
|---|---|
| Frontend | React + Vite (JS), `App.jsx` (no `.js`) |
| Estilos | Tailwind CSS v4 (tema en `@theme` dentro de `index.css`) |
| Rutas | React Router DOM |
| Iconos | lucide-react |
| Datos / caché / sin conexión | @tanstack/react-query + persistencia en IndexedDB (`@tanstack/query-async-storage-persister` + `idb-keyval`) |
| Backend | Supabase: Auth, Postgres, Storage, Realtime, Edge Functions, pg_cron |
| PWA | vite-plugin-pwa (Workbox) |
| QR | qrcode.react |
| Fotos | browser-image-compression + react-easy-crop (editor: recortar y girar) |
| Hosting | Netlify (deploy automático con push a `main`) |
| Mantener Supabase activo | GitHub Actions (cron semanal) |
| Editor | VS Code |

---

## Estructura

```
mi-lista-compras/
├─ .github/workflows/keepalive.yml
├─ supabase/
│  ├─ migrations/                    ← SQL versionado
│  └─ functions/aceptar-invitacion/index.ts
├─ public/
│  ├─ icons/                         ← icono bolsa de papel (192, 512, maskable, apple-touch)
│  ├─ _headers                       ← cabeceras de seguridad
│  └─ _redirects                     ← /*  /index.html  200
├─ src/
│  ├─ main.jsx
│  ├─ App.jsx        ← proveedores: Router, QueryClient persistido, sesión
│  ├─ Core.jsx       ← ENLACE: importa todos los componentes y define rutas + layout
│  ├─ index.css      ← Tailwind v4 + paleta
│  ├─ lib/
│  │  ├─ supabase.js
│  │  ├─ queryClient.js
│  │  ├─ imagenes.js     ← compresión a WebP
│  │  └─ formato.js      ← € y cantidades (es-ES)
│  ├─ hooks/
│  │  ├─ useAuth.js
│  │  ├─ useListaActual.js
│  │  ├─ useCatalogo.js
│  │  ├─ useSugerencias.js
│  │  └─ useRealtime.js
│  └─ components/
│     ├─ Login.jsx · Registro.jsx · Restablecer.jsx · RutaProtegida.jsx
│     ├─ ListaActual.jsx    ← lista de la compra activa
│     ├─ ItemLista.jsx · AvisoDuplicado.jsx
│     ├─ Form.jsx           ← añadir producto a la lista actual
│     ├─ Catalogo.jsx       ← catálogo de productos (solo el owner lo administra)
│     ├─ FormProducto.jsx   ← crear/editar producto (solo owner)
│     ├─ Aprobaciones.jsx   ← provisionales + sugerencias pendientes (solo owner)
│     ├─ FotoModal.jsx
│     ├─ Ajustes.jsx · Invitar.jsx
│     └─ Navbar.jsx
├─ .env.local        ← VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY (en .gitignore)
├─ .env.example
└─ CLAUDE.md
```

**Convención:** los componentes se importan en `Core.jsx`, que monta las rutas y el layout (Navbar). `App.jsx` solo envuelve con los proveedores y renderiza `<Core />`. La lógica de Supabase, la caché y el tiempo real van en `hooks/`; los componentes solo pintan y llaman a los hooks.

---

## Usuarios y roles

- **Varios hogares** (`households`), totalmente aislados entre sí por RLS. Cada usuario pertenece a un solo hogar; cada hogar tiene como máximo **5 personas**, owner incluido (una por color).
- **Catálogo compartido:** los productos aprobados (nombre, unidad, foto, categoría) son **comunes a todas las casas**. Cada casa tiene **su propio precio y su propio supermercado** de cada producto (tabla `precios`) y **su propio orden** de categorías (tabla `categoria_orden`); las categorías son comunes. Los provisionales son de su casa hasta que su owner los aprueba.
- **Admin de plataforma** (Luis, tabla `plataforma_admins`): además de owner de su casa, puede generar invitaciones de tipo **«hogar»**. Quien se registra con una crea **su propia casa** (con las categorías iniciales) y queda como su owner; desde ahí invita a su familia.
- **Roles:**
  - `owner` (uno por casa): invita, expulsa, crea y edita productos y categorías del catálogo común, pone los precios de su casa y aprueba los provisionales y sugerencias de su casa. **Borrar productos o categorías comunes: solo el admin de plataforma** (afecta a todas las casas).
  - `miembro`: **solo usa la lista actual** (añadir, marcar, editar) y crea productos provisionales. No ve Catálogo, Aprobaciones ni Ajustes.
- **Color automático** al unirse, el siguiente libre de esta paleta (no se repite dentro del hogar):

| Orden | Nombre | Fondo | Borde/inicial |
|---|---|---|---|
| 1 | rosa | `#F8C8D8` | `#C2185B` |
| 2 | menta | `#BDEFD8` | `#2E8B66` |
| 3 | lavanda | `#D6CCF7` | `#5E45B5` |
| 4 | amarillo | `#FFE9A3` | `#A07800` |
| 5 | celeste | `#BFE3FA` | `#1D6FA8` |

  El indicador del usuario es un puntico pequeño con el color de fondo, borde más oscuro y la **inicial** dentro, para distinguirlos también a pleno sol.

---

## Funcionalidades

### Lista actual (`ListaActual.jsx`)
- Productos agrupados por **categoría** (orden de pasillos) o por **supermercado**, a elegir con «Agrupar por». Sin fila de filtros (saturaba la vista). Agrupando por supermercado, «Cualquiera» tiene su grupo («En cualquier supermercado») tras las tiendas. La elección se recuerda en el móvil (localStorage).
- Cada ítem muestra:
  - nombre y cantidad con su unidad (ej. "1,5 kg");
  - nota opcional;
  - miniatura de la foto (al tocarla abre `FotoModal`). Sin foto, dibujo de relleno en gris claro: un **filete** si la categoría es de carne (carnes, pollo, aves, embutidos) y una **cajita** en el resto;
  - puntico de color de quien lo añadió;
  - etiqueta discreta **"nuevo"** si el producto es provisional.
- Un toque en el check lo marca como **cogido**: queda tachado, **en gris**, y pasa a una sección **«Cogidos»** al final de la lista (el último cogido arriba). Se puede desmarcar.
- **Totales arriba:** "Pendiente X €" y "Cogido Y €" (cantidad × precio del producto). Los productos sin precio no suman y se indica que faltan precios.
- **Tiempo real:** los cambios de los demás aparecen al instante.
- **Ciclo de compra:**
  - La compra **empieza sola** al marcar el primer cogido (`households.compra_iniciada_at`).
  - Mientras hay compra activa se muestra una franja: "Compra en curso · iniciada por X hace N min · **Finalizar compra**".
  - **Finalizar** (botón o automático a las **12 h** de iniciarse): se borran los cogidos, los pendientes se quedan para la próxima y se borran los productos provisionales que ya no tengan ítems en la lista.

### Listas de comprobación (`Checklist.jsx`, ruta `/listas/:id`)
- Listas **reutilizables de una casa** (hoy solo «Parrilla», en la casa de Luis): cosas que llevar que se quedan siempre; se marcan al prepararlo todo (lo marcado baja al final, en gris). Con todo marcado aparece **«Todo listo»**: desmarca la lista entera para la próxima vez (**nunca borra elementos**; solo se quitan con su X). Con algo marcado, «Desmarcar todo» hace lo mismo.
- Son textos libres (no productos del catálogo), sin repetidos. Cualquier miembro de la casa añade y marca; **quitar elementos solo el owner**, con confirmación (la BD también lo exige, migración 14). Las listas en sí **solo se crean por SQL** (no hay botón en la app); la migración 13 creó «Parrilla» para la casa del admin de plataforma.
- Pestaña en la Navbar justo después de Lista (icono de llama si el nombre es de parrilla/barbacoa/asado). Los **miembros** ven la Navbar (Lista + estas listas) solo si su casa tiene alguna.
- Tablas `checklists` (casa, nombre) y `checklist_items` (lista, casa, texto, marcado), con RLS por hogar y en Realtime.

### Añadir a la lista (`Form.jsx`)
- Hoja que sube desde abajo con buscador y **autocompletado** sobre el catálogo (sin distinguir mayúsculas ni tildes).
- Se elige el producto, la cantidad (su unidad viene del producto) y una nota opcional.
- **Duplicado:** si el producto ya está **pendiente** en la lista, se abre `AvisoDuplicado`: "La leche ya está en la lista (2 ud, la añadió Luis)", con dos opciones: **Sumar cantidad** o **Fue un error**.
  - Si el producto está **cogido** en la compra actual, no cuenta como duplicado y se crea un pendiente nuevo.
- **Producto que no existe:** aparece "Crear «X»" con nombre, categoría (por defecto *general*), unidad, **supermercado (obligatorio para todos; se elige con los botones de logos o se escribe; por defecto «No lo sé / Cualquiera»)**, cantidad y nota. La BD también lo exige (`crear_producto_provisional` falla sin supermercado). Los **miembros no ven precio ni foto** (el owner los completa al revisarlo en Aprobaciones); el owner sí puede ponerlos opcionalmente. Se crea como **provisional** y solo vive en la lista hasta que el owner lo apruebe.

### Catálogo (`Catalogo.jsx`) — solo owner
- Catálogo **común** a todas las casas, por categoría, con buscador y botón **+** para añadirlos rápido a la lista actual.
- Los owners crean y editan productos (`FormProducto.jsx`): nombre, categoría, unidad y foto son comunes; el **precio y el supermercado** (dónde lo compra esa casa, con sugerencias de los ya usados) **son de su casa**. El supermercado se muestra con su **logo** (pequeño) en el catálogo, la ficha, el buscador y la lista: `lib/supermercados.js` reconoce las cadenas habituales en España por el nombre escrito y `public/supermercados/` guarda sus logos (empaquetados en la app: funcionan sin conexión y no se piden a terceros). Si no es una cadena conocida, se muestran sus iniciales. **«Cualquiera»** (se guarda ese texto; se reconocen variantes como «No lo sé») significa que se puede comprar en cualquier sitio: icono de tienda genérico y sin logo en las filas de la lista. Al editar, las cadenas aparecen como botones con logo para elegir sin escribir. Borrar solo lo ve el admin de plataforma.
- Los miembros **no ven el catálogo**: buscan sus productos desde el **+** de la lista. (La sugerencia de foto/precio queda en el código y en la BD, pero sin acceso desde la UI de los miembros.)

### Aprobaciones (`Aprobaciones.jsx`) — solo owner
- **Provisionales:** el owner los revisa, corrige si hace falta y los aprueba (pasan al catálogo) o los descarta.
- **Sugerencias de foto/precio:** el owner las aprueba (se aplican al producto) o las rechaza.
- Badge con el número de pendientes en la Navbar (solo visible para el owner).

### Ajustes (`Ajustes.jsx`) — solo owner
- **Miembros:** no tienen pestaña de Ajustes. Tocando su puntico arriba a la derecha de la Lista se abre **«Mi cuenta»** (`MiCuenta.jsx`): nombre, color (asignado, no se elige) y cerrar sesión.
- **Owner:** «Mi perfil» igual que arriba, y además:
  - generar invitación (`Invitar.jsx`): QR, copiar/compartir enlace y **«Enviar por correo»** (abre la app de correo con asunto y texto ya escritos, `mailto:`). El admin de plataforma ve además **«Invitar a crear su propia casa»**;
  - ver y revocar invitaciones activas;
  - ver miembros y expulsar;
  - **categorías:** crear, renombrar, borrar y reordenar. Al borrar una con productos se avisa de cuántos tiene y hay que elegir a qué categoría pasarlos (RPC `borrar_categoria`; nunca quedan huérfanos). No se puede borrar la última;
  - **fotos:** cuántas hay y cuánto ocupan, y botón para limpiar las que no usa nadie.

### Auth
- **Login:** email y contraseña. La sesión queda persistida.
- **Registro:** solo desde el QR (`/unirse?token=...`). El formulario pide nombre, email y contraseña (mínimo 10 caracteres) y llama a la Edge Function `aceptar-invitacion`.
- **Recuperar contraseña:** con el email por defecto de Supabase, redirigiendo a `/restablecer`.
- **Registro público DESACTIVADO** en Supabase (Auth → Providers → Email → "Allow new users to sign up" = off).

### Datos generales
- Moneda en euros con formato `es-ES` (`Intl.NumberFormat`).
- **Unidades:** `ud`, `kg`, `g`, `l`, `ml`, `caja`, `paquete`, `docena`. El precio es **por esa unidad**; no hay conversión entre unidades.
- **Categorías iniciales, en este orden:** frutas, verduras, despensa, bebidas, limpieza, higiene, general.

---

## Modelo de datos (Postgres)

Todas las tablas tienen `household_id`, **RLS activado** y política cerrada por defecto.

**households**
- `id uuid pk`
- `nombre text`
- `compra_iniciada_at timestamptz null`
- `compra_iniciada_por uuid null`
- `created_at`

**members**
- `user_id uuid pk → auth.users on delete cascade`
- `household_id`
- `nombre text (1–40)`
- `color text`
- `rol text check in ('owner','miembro')`
- `created_at`
- `unique (household_id, color)`

**categories** (comunes)
- `id`
- `nombre text (1–30)`, único sin distinguir mayúsculas

**categoria_orden** (orden de pasillos de cada casa)
- `household_id`, `category_id`, `orden`; pk `(household_id, category_id)`. Una categoría nueva se añade al final del orden de todas las casas.

**products** (catálogo común + provisionales)
- `id`
- `household_id` **null en los aprobados** (comunes); el de su casa en los provisionales
- `nombre text (1–60)`
- `nombre_normalizado text` (generado: `lower(unaccent(nombre))`)
- `category_id`
- `unidad text check in (...)`
- `foto_path text null`
- `estado text check in ('aprobado','provisional')`
- `creado_por`
- `created_at`, `updated_at`
- únicos: `nombre_normalizado` entre los aprobados; `(household_id, nombre_normalizado)` entre los provisionales

**precios** (datos del producto en cada casa)
- `household_id`, `product_id`, `precio numeric(10,2) null check (precio >= 0)`, `supermercado text null (1–40)`, `updated_at`
- al menos uno de los dos (`precio` o `supermercado`); si se quitan ambos, la fila se borra
- pk `(household_id, product_id)`

**list_items**
- `id`
- `household_id`
- `product_id → products on delete cascade`
- `cantidad numeric(10,3) check (cantidad > 0)`
- `nota text null (≤ 100)`
- `anadido_por`
- `cogido bool default false`
- `cogido_por`, `cogido_at`
- `created_at`
- **Índice único parcial** `(household_id, product_id) where cogido = false`: un pendiente por producto en cada casa.

**sugerencias**
- `id`
- `household_id`
- `product_id`
- `tipo text check in ('foto','precio')`
- `precio_sugerido numeric(10,2) null`
- `foto_path null`
- `sugerido_por`
- `estado text check in ('pendiente','aprobada','rechazada')`
- `created_at`

**invitaciones**
- `id`
- `household_id`
- `token_hash text unique` (sha256, **nunca el token en claro**)
- `creada_por`
- `expira_at` (creación + 48 h)
- `usada_at null`, `usada_por null`
- `revocada bool default false`
- `tipo text check in ('miembro','hogar')` (por defecto `miembro`)

**plataforma_admins**
- `user_id pk → auth.users`. RLS sin políticas: solo se consulta con `es_admin_plataforma()`.

**Columnas que nunca vienen del cliente:** `household_id`, `anadido_por`, `creado_por`, `sugerido_por`, `cogido_por` y las fechas se rellenan con **triggers** a partir de `auth.uid()`.

### Funciones (RPC)
Todas `security definer` con `set search_path = ''`, y todas validan la pertenencia al hogar y el rol.

- Helpers: `mi_household()`, `es_owner()`.
- `agregar_item(product_id, cantidad, nota, sumar bool)`: si ya hay un pendiente y `sumar = false`, devuelve el conflicto con los datos del ítem existente (para mostrar el aviso); si `sumar = true`, suma la cantidad.
- `crear_producto_provisional(nombre, category_id, unidad, supermercado, precio, cantidad, nota, ...)`: crea el producto provisional y su ítem en una sola transacción; el supermercado es obligatorio y se guarda como el de esa casa.
- `marcar_cogido(item_id, cogido bool)`: si no hay compra activa, la inicia.
- `finalizar_compra()`: lógica descrita arriba; también la usa el cron.
- `aprobar_producto(product_id, cambios jsonb)`, `descartar_provisional(product_id)` — owner.
- `aprobar_sugerencia(id)`, `rechazar_sugerencia(id)` — owner.
- `crear_invitacion(tipo)`: owner; genera el token y guarda su hash; **devuelve el token en claro una sola vez**. `tipo = 'hogar'` solo para el admin de plataforma.
- `alta_miembro(...)`, `alta_hogar(user_id, nombre, nombre_hogar)` — solo `service_role` (Edge Function).
- `es_admin_plataforma()`.
- `revocar_invitacion(id)`, `expulsar_miembro(user_id)` — owner; expulsar también borra sus sesiones.
- `poner_precio(product_id, precio)`, `poner_supermercado(product_id, supermercado)` — owner; datos de su casa (null = quitarlo).
- `reordenar_categorias(ids uuid[])` — owner; orden de su casa. `borrar_categoria(id, destino)` — admin de plataforma.
- `fotos_huerfanas()`, `uso_fotos()` — owner; para la limpieza de Storage.
- `ping()`: devuelve 1. Es la única ejecutable por `anon`; la usa el keepalive.
- `bootstrap_owner(email, nombre)`: se ejecuta **una sola vez a mano** en el SQL Editor y crea el hogar, las categorías y el owner. Luego se revoca (o se borra).

### Políticas RLS (resumen)
| Tabla | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| members | su hogar | — (solo Edge Function) | el propio `nombre` | owner (vía RPC) |
| categories | cualquier casa | owner | owner | admin de plataforma (vía RPC) |
| categoria_orden | su hogar | vía RPC | vía RPC | — |
| products | aprobados: todas las casas; provisionales: su casa | owner, o miembro solo `provisional` (vía RPC) | owner (aprobados y provisionales de su casa; `estado` solo vía RPC) | aprobados: admin de plataforma; provisionales: owner de su casa |
| precios | su hogar | vía RPC (`poner_precio`) | vía RPC | vía RPC |
| list_items | su hogar | miembros (vía RPC) | miembros del hogar | miembros del hogar |
| sugerencias | owner + autor | miembros | owner (vía RPC) | owner |
| invitaciones | owner | vía RPC | vía RPC | — |

### pg_cron
Cada 15 min: para los hogares con `compra_iniciada_at < now() - interval '12 hours'`, ejecutar la lógica de `finalizar_compra`.

### Realtime
Publicación para `list_items`, `products`, `precios`, `sugerencias` y `households`. El cliente se suscribe filtrando por `household_id`, salvo `products` (catálogo común), donde RLS filtra los eventos.

---

## Storage

- Bucket **`productos`**, **privado**. Límite de 2 MB. Solo `image/webp`, `image/jpeg` y `image/png`.
- **Rutas:**
  - `{household_id}/catalogo/{product_id}/{uuid}.webp` — escribe el owner de esa casa; **todas las casas pueden leerlas** (catálogo común);
  - `{household_id}/provisional/{uuid}.webp` y `{household_id}/sugerencias/{uuid}.webp` — los miembros escriben.
- Las políticas validan que `storage.foldername(name)[1]` sea el hogar del usuario.
- Las fotos se sirven con **URLs firmadas** (1 h) y se cachean en el cliente.
- Al hacer o elegir una foto se abre un **editor a pantalla completa** (`EditorFoto.jsx`): recorte **cuadrado** (como las miniaturas), zoom y giro de 90°. Hay botón "Editar" para volver a recortarla antes de guardar.
- Antes de subir, el cliente comprime: WebP, máximo 1200 px, unos 200 KB.
- Al aprobar una sugerencia de foto, se mueve o copia a `catalogo/` y se borra la anterior.
- En la v1, subir fotos necesita conexión.
- **Limpieza:** Supabase no deja borrar archivos desde SQL. `fotos_huerfanas()` lista las fotos del hogar que no usa ningún producto ni sugerencia pendiente y tienen más de 1 día (p. ej. las de provisionales que borra `finalizar_compra`); la app del owner las borra con la API de Storage **una vez al día** al abrirse, y también a mano desde Ajustes.

---

## Edge Function `aceptar-invitacion`

1. Recibe `{ token, nombre, email, password }`. Valida los formatos y que la contraseña tenga mínimo 10 caracteres.
2. Calcula el `sha256(token)` y **reclama la invitación de forma atómica**: `update ... set usada_at = now() where token_hash = $1 and usada_at is null and not revocada and expira_at > now() returning *`.
3. Crea el usuario con `auth.admin.createUser({ email, password, email_confirm: true })`.
4. Según el `tipo` de la invitación (guardado en la BD, nunca lo decide el cliente): `miembro` → `alta_miembro` (rol `miembro`, siguiente color libre); `hogar` → `alta_hogar` (crea la casa con el `nombre_hogar` opcional y el usuario como owner).
5. Si falla el paso 3 o el 4, **libera la invitación** (`usada_at = null`) y borra el usuario si llegó a crearse.
6. Devuelve errores genéricos (no revela si un email existe). Responde con CORS limitado al dominio de Netlify.

La `service_role` key **solo** vive en los secrets de la Edge Function.

---

## Sin conexión y sincronización

Se va poco la señal, pero la app tiene que aguantarlo:

- `vite-plugin-pwa`: la app abre sin conexión (precache del shell).
- React Query persistido en IndexedDB: la lista actual y el catálogo se ven sin conexión.
- **Mutaciones optimistas** (marcar, añadir, editar cantidad). Sin conexión quedan en pausa y se reanudan al volver la señal, también tras recargar (usar `setMutationDefaults` para que las mutaciones pausadas sobrevivan a la recarga).
- Al reconectar: invalidar queries y resuscribirse a Realtime.
- **Conflicto de duplicado sin conexión:** si al sincronizar ya existe un pendiente del mismo producto, se envía `sumar = true` y se muestra un aviso discreto: "Se sumó a la leche que ya había añadido X".
- Marcar o desmarcar el mismo ítem a la vez: gana el último cambio.
- Al **cerrar sesión**: `queryClient.clear()` y borrar la persistencia de IndexedDB.

---

## Diseño

- **Nombre:** "Mi lista de compras". `short_name`: "Mi lista".
- **Un solo tema claro** (sin modo oscuro ni selector).
- **Paleta:**
  - fondo gris muy claro `#F5F5F7`;
  - tarjetas blancas `#FFFFFF`;
  - texto gris oscuro `#3A3A44`;
  - texto secundario `#8A8A96`;
  - bordes `#E6E6EB`;
  - acentos pastel (los de usuarios más un verde menta suave para el check cogido).
- **Icono:** bolsa de papel de la compra, en SVG. Hay que generar 192, 512, maskable y apple-touch-icon. `theme_color` y `background_color` acordes a la paleta.
- **Pensada para el móvil:**
  - objetivos táctiles grandes (check de al menos 44 px);
  - botón flotante "+" para añadir;
  - hojas que suben desde abajo para los formularios;
  - Navbar inferior para el owner: **Lista**, sus listas de comprobación (p. ej. **Parrilla**), **Catálogo**, **Aprobaciones** y **Ajustes**. Los miembros solo tienen Navbar si su casa tiene listas de comprobación (Lista + esas listas).
- Los cogidos se muestran con `line-through`, en gris y agrupados al final de la lista.

---

## Seguridad (checklist)

- [ ] Registro público desactivado; las altas solo por la Edge Function con token.
- [ ] Tokens de invitación de 32 bytes aleatorios, hash sha256, un solo uso, 48 h y revocables.
- [ ] RLS en **todas** las tablas, cerrado por defecto.
- [ ] Acciones de owner validadas en la BD.
- [ ] Columnas de autoría y hogar puestas por triggers.
- [ ] Funciones `security definer` con `search_path = ''`; `revoke execute ... from public, anon` salvo `ping()`.
- [ ] Constraints de valores y longitudes.
- [ ] Bucket privado, con límite de tamaño y de tipos MIME, políticas por hogar y URLs firmadas.
- [ ] Solo la clave `anon` en el frontend; `.env.local` en `.gitignore`.
- [ ] Contraseña mínima de 10 caracteres (configurada también en Supabase Auth).
- [ ] Expulsar miembro → borrar sus sesiones.
- [ ] Logout → limpiar la caché local.
- [ ] Cabeceras en `public/_headers`:
  - CSP: `default-src 'self'`; `connect-src` con el dominio de Supabase, `https` y `wss`; `img-src 'self' blob: data:` más Supabase Storage;
  - HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` (cámara solo `self`) y `frame-ancestors 'none'`.
- [ ] Site URL y Redirect URLs de Supabase Auth limitadas al dominio de Netlify (y `localhost` en desarrollo).
- [ ] Antes de producción: Supabase **Security Advisor** y **Performance Advisor** sin avisos, y `npm audit` limpio.
- [ ] Repo de GitHub **privado**.

---

## Despliegue

- **Netlify:**
  - build `npm run build`, publish `dist`;
  - variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`;
  - deploy automático en push a `main`.
- `public/_redirects`: `/*  /index.html  200`.
- **Keepalive** (`.github/workflows/keepalive.yml`): cron los lunes (`0 8 * * 1`) y `workflow_dispatch`. Hace un `POST` a `/rest/v1/rpc/ping` con la URL y la clave `anon` guardadas en los *Secrets* del repo. Evita que Supabase gratis pause el proyecto tras 7 días sin actividad.
- **Edge Function:** `supabase functions deploy aceptar-invitacion` con los secrets configurados.

---

## Fuera de la v1 (no implementar)

- Notificaciones push.
- Historial de compras.
- Precios por supermercado (varios precios de un producto según la tienda). Sí existe un único campo «supermercado» por producto y casa.
- Modo oscuro.
- Subir fotos sin conexión.

---

## Fases

1. **Setup:** proyecto Vite, Tailwind v4, dependencias, estructura de carpetas, `lib/supabase.js`, `.env.example`, `Core.jsx` con rutas vacías.
2. **Base de datos:** migraciones SQL (tablas, triggers, RLS, RPC, Storage, Realtime, pg_cron) y `bootstrap_owner`. Incluir una guía paso a paso para ejecutarlo en Supabase.
3. **Edge Function** `aceptar-invitacion`.
4. **Auth:** `useAuth`, Login, Registro (QR), Restablecer, RutaProtegida y Navbar.
5. **Lista actual:** `useListaActual`, ListaActual, ItemLista, Form, AvisoDuplicado, totales, ciclo de compra y Realtime.
6. **Catálogo:** Catalogo, FormProducto, fotos (compresión, subida, URLs firmadas) y FotoModal.
7. **Aprobaciones:** provisionales y sugerencias.
8. **Ajustes:** Invitar (QR), invitaciones, miembros, expulsar y orden de categorías.
9. **PWA y sin conexión:** manifest, iconos, service worker, persistencia y cola de mutaciones.
10. **Despliegue y seguridad:** Netlify, `_headers`, `_redirects`, keepalive y repaso completo del checklist.
