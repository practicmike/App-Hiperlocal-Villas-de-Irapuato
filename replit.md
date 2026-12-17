# OrbiTú Villas (App Hiperlocal · Villas de Irapuato)

Guía de confianza de Villas de Irapuato, hecha por los vecinos. El inicio pregunta «¿Qué necesitas hoy?» (escrito o por voz, con tus búsquedas frecuentes como atajo) y el radar muestra sobre las calles reales lo que te queda más cerca, en metros. Cada tarjeta lleva a WhatsApp. No es anónima: el creador conoce en persona a cada vecino que entra.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — API (puerto 8080, rutas `/api/*`)
- `pnpm --filter @workspace/villas-web run dev` — web (puerto 5173, ruta `/`). En local: `API_PROXY=http://localhost:8080`
- `pnpm --filter @workspace/db run push` — aplica el esquema a la base
- `pnpm --filter @workspace/api-spec run codegen` — regenera hooks y Zod tras editar `lib/api-spec/openapi.yaml`
- `pnpm --filter @workspace/api-server run test` — pruebas del buscador
- `pnpm run typecheck` / `pnpm run build`

### Primer arranque

1. `pnpm --filter @workspace/db run push`
2. (Replit/local) `ADMIN_NAME="Tu nombre" ADMIN_PHONE=4621234567 pnpm --filter @workspace/scripts run crear-admin` → imprime `/llave/<token>`. Ábrelo en tu teléfono, en tu dominio. Si lo vuelves a correr, la llave anterior deja de servir.
3. Opcional: `pnpm --filter @workspace/scripts run cargar-demo` (16 estrellas ficticias, solo si la tabla está vacía). Bórralas o desactívalas cuando cargues los comercios fundadores.

### Variables de entorno

| Variable | Obligatoria | Uso |
|---|---|---|
| `DATABASE_URL` | Sí | Postgres |
| `CREATOR_NAME` | No (`Mike`) | Nombre visible del creador |
| `CREATOR_WHATSAPP` | Recomendada | WhatsApp del creador, 10 dígitos o con lada |
| `CREATOR_MESSAGE` | No | Presentación personal |
| `CREATOR_PHOTO_URL` | No | Foto del creador |
| `OPENAI_API_KEY` | No | Activa la búsqueda semántica y "Refinar con IA". Sin ella, la búsqueda funciona por palabras y el botón se oculta |
| `OPENAI_EMBEDDING_MODEL` / `OPENAI_CHAT_MODEL` | No | `text-embedding-3-small` / `gpt-4o-mini` |

No se necesita `SESSION_SECRET`: las sesiones y llaves son tokens aleatorios guardados como hash.

## Despliegue en Vercel

El mismo repo corre en Replit (desarrollo) y en Vercel (producción). `vercel.json` ya trae instalación, build, salida y rutas. **No se necesita terminal.**

1. **Base de datos:** Vercel → proyecto → *Storage* → *Create Database* → **Neon** → conectar al proyecto. Esto crea `DATABASE_URL` solo.
2. **Variables** (*Settings → Environment Variables*): `SETUP_TOKEN` (una clave larga que inventes, mínimo 16 caracteres), `CREATOR_WHATSAPP` y, si quieres, `CREATOR_NAME`, `CREATOR_MESSAGE`, `CREATOR_PHOTO_URL`, `OPENAI_API_KEY`.
3. **Redeploy** (las variables nuevas solo aplican a despliegues nuevos).
4. Abre `https://<tu-dominio>/setup`, escribe la clave, tu nombre y tu WhatsApp. Se crean las tablas y tu cuenta, y te entrega tu llave de creador.

Si perdiste tu llave: vuelve a `/setup` con el mismo WhatsApp; la anterior deja de servir.

**Cambios al esquema:** edita `lib/db/src/schema/`, corre `pnpm --filter @workspace/db run generate` (crea la migración SQL y la embebe en el código) y despliega. **No hay que volver a `/setup`:** la API aplica sola las migraciones pendientes con la primera petición después del deploy (`artifacts/api-server/src/app.ts`, idempotente y con candado). Reenviar `/setup` genera una llave de creador nueva y anula la anterior; úsalo solo si perdiste tu llave.

Cómo funciona: el build empaqueta la API en `artifacts/api-server/dist/vercel.mjs` y `api/index.mjs` la expone como una sola función para `/api/*`. Las migraciones viajan dentro de ese paquete (`lib/db/src/migrations.generated.ts`), así no dependen de que Vercel copie archivos sueltos. Sin `DATABASE_URL` o sin tablas, la API responde 503 con lo que falta, y la web lo muestra en lugar de un error genérico.

## Stack

pnpm workspaces · Node 24 · TypeScript 5.9 · Express 5 · Postgres + Drizzle · Zod · Orval (OpenAPI → hooks) · React 19 + Vite + Tailwind 4 · d3-zoom.

## Where things live

- Esquema: `lib/db/src/schema/` (`residents`, `places`, `activity`, `homes`)
- Contrato de la API: `lib/api-spec/openapi.yaml` (fuente de verdad; regenera tras cambiarlo)
- Rutas: `artifacts/api-server/src/routes/` (`auth`, `universe`, `admin`)
- Buscador: `artifacts/api-server/src/lib/search-core.ts` (puro, con pruebas) y `lib/ai.ts` (OpenAI)
- Inicio y radar: `artifacts/villas-web/src/pages/HomePage.tsx`, `src/components/RadarMap.tsx` (Leaflet + OpenStreetMap), `src/lib/geo.ts`
- Novedades (sin push, dentro de la app): `src/components/NovedadesSheet.tsx`
- Guardados (favoritos del vecino, en la base: tabla `saved_places`): `src/lib/saved.ts`, botón en `PlaceSheet.tsx`
- Paleta y constelaciones: `artifacts/villas-web/src/index.css`, `src/lib/constellations.ts`

## Architecture decisions

- **Acceso por llave personal, sin contraseñas ni SMS.** Camino principal: en Panel → Vecinos, «Dar de alta» con nombre y WhatsApp; el vecino queda aprobado y escanea el QR de su llave en tu teléfono (o se la mandas por WhatsApp). Si alguien te encuentra solo: en /unirme deja nombre y WhatsApp (sin código), queda pendiente y al aprobarlo te sale el mismo QR. Los códigos de invitación ya no se usan en pantalla (la ruta /auth/join sigue por compatibilidad). Solo se guarda el hash SHA-256 de llaves y sesiones. Regenerar o bloquear corta el acceso al instante.
- **Universo en 2D con profundidad, no 3D real.** La regla "fluido en gama media" pesa más; el zoom solo cambia dos variables CSS por cuadro (`--kl`, `--ks`), sin renders de React.
- **Sin resultados no se manda a WhatsApp.** El vecino elige «Recomendar o proponer» (queda en `searches.suggestion`, visible en Panel → Búsquedas) o «Intentar otra búsqueda».
- **Búsqueda: palabras + embeddings, gana el mayor.** El embedding de cada lugar se calcula al guardarlo (no en cada búsqueda); el de la consulta se cachea. Toda búsqueda se registra para medir y para que las vacías lleguen al creador.
- **Impulso pagado separado de la relevancia.** `places.boost` suma como máximo 0.1 al orden; el brillo en pantalla es relevancia pura y lo patrocinado se marca. Aún no hay UI para cobrarlo.
- **Privacidad por diseño.** Los vecinos nunca aparecen en el universo; su WhatsApp solo lo ve el creador; el nombre en una recomendación requiere permiso explícito; las quejas no se publican.

## Product

- Inicio: la pregunta, el micrófono grande y atajos. Atajos = tus búsquedas frecuentes (3 o más); si no, lo más buscado en Villas por al menos 2 vecinos; si no hay, los giros con más lugares.
- Radar: calles reales, tú al centro con anillos de 200 y 500 m. Al buscar muestra solo lo que coincide; "o explora lo que hay cerca" muestra todo. Lista por distancia; los oficios y lo que no tiene ubicación van en "A domicilio", sin punto en el mapa.
- Ubicación del vecino: se pide al abrir el radar, vive en memoria y nunca se manda al servidor. A más de 5 km de Villas el radar abre en Villas, sin distancias.
- Ubicación de cada lugar: en el panel, «Usar mi ubicación» parado en el local (o pegando coordenadas de Google Maps).
- Novedades: campana con punto cuando hay algo que no has visto (Hoy en Villas + lugares nuevos de los últimos 7 días). Sin notificaciones push.
- Tarjeta: quién es, qué ofrece, quién lo recomienda, botón a WhatsApp, "Lo recomiendo" y queja privada.
- Vista en lista equivalente.
- Panel del creador: señales de que funciona, invitaciones, aprobar vecinos y enviar llaves, alta de lugares, búsquedas sin resultado y quejas.
- «Te lo paso» (la hoja de referencia de BNI, `src/lib/passes.ts` y `passes-rank.ts` en la API), sin que nadie elija a mano: al registrar una visita en A, el sistema le pasa el vecino a otro comercio que él aún no conoce y que tiene regalo de bienvenida (vale 7 días). Reparto parejo: primero el que menos pases ha recibido este mes; empate, de otra categoría y luego el más cercano. Nunca a un competidor (mismo giro), a casas, ni de un ejemplo a un lugar real. En la caja, un toque lo cambia a la segunda opción. Cuando el otro comercio escanea al vecino, ve «Viene de parte de A» y el pase se canjea. El regalo lo paga quien lo recibe, como siempre; no hay puntos ni dinero entre comercios. El vecino ve sus pases en el inicio y en Credencial. Cada comercio ve «Mandaste / Te mandaron» del mes. Quien manda vecinos sube en búsquedas: +1 de impulso por vecino que llegó en 30 días, máximo 5, con el mismo tope que el impulso pagado. Un comercio sin regalo de bienvenida no recibe pases.

- «Busco ser vecino de Villas» (módulo **Vivir aquí**, `/vivir`, separado del buscador; `src/pages/VivirPage.tsx`, API en `routes/homes.ts`, lógica pura con pruebas en `lib/homes-core.ts`). Quien busca casa la describe con sus palabras, escrita o dictada (hasta 60 s); entre más detalle, mejor match. La IA (o palabras clave sin IA) saca renta/compra, recámaras, presupuesto, cuándo y gustos, y quita datos personales del texto público; el prospecto corrige lo que entendimos. Vecino con llave = «Me quiero mudar dentro de Villas»; persona de fuera = deja nombre y WhatsApp que solo ve el creador y vuelve a su búsqueda con la cookie `villas_vivir`. Quien ofrece casa abre el link de modo comercio de su casa (el mismo de Lugares): ve búsquedas sin nombres y ofrece sus casas (las que comparten su WhatsApp). El creador sube todas las casas y desde Panel → Vivir aquí corrige el texto público, despublica y ofrece cualquier casa. Doble aceptación: al aceptar, vecino o casa con contacto directo → WhatsApp entre ellos; persona de fuera → el creador los presenta (push «interesado» y queda en Interesados). Reglas: 1 oferta por casa y búsqueda, máximo 5 esperando respuesta, la oferta vence a los 7 días y la búsqueda a los 30 (se renueva con un toque). En pantalla nunca se dice «dueño»: «quien ofrece la casa». Para visitantes es la vitrina de Villas: tarjeta «¿Buscas casa en Villas?» en su inicio, casas con precio filtradas por renta/venta, «Lo que tendrías cerca» (conteos reales de la guía) y Mike visible en todo el módulo («¿Dudas? Mike» fijo arriba). Las casas se editan en Panel → Vivir aquí → Casas (no en Lugares): «Cuéntanos cómo es vivir aquí» es la descripción que hace el match, y quien ofrece también la puede escribir o dictar desde su link («Tus casas»). El match compara las dos descripciones: con IA por significado y, siempre, por las palabras que comparten («Ustedes dos hablan de lo mismo: perro, patio, primaria»); las explicaciones van en frases, no en etiquetas. Los datos duros (recámaras, baños, cochera, plantas, jardín, m²; según sea casa, depa, local o terreno) se capturan en «Lo básico» y se muestran en frases, nunca como etiquetas: una línea en la lista («3 recámaras, cochera para 2 carros y jardín», `factsLine`) y la frase completa en la ficha (`homeFacts`, `factsSentence` en `homes-core.ts`). El jardín cuenta como patio y «1 planta» como «sin escaleras» en el match. El corazón dice «Me late». Panel → «Ver como visitante» navega OrbiTú sin sesión (encabezado `x-orbitu-vista: visitante`; solo quita permisos) con una franja para salir. La bienvenida (`Intro.tsx`, VERSION 3) agrega la pantalla de casas en segundo lugar; /unirme enlaza al módulo sin cuenta.

- «Refinar con IA» en cada campo de descripción (búsqueda de casa, casa, lugar): `POST /api/ai/refine`, sin inventar cualidades; se puede deshacer. Sin `OPENAI_API_KEY` el botón no aparece. En casas recibe lo capturado en el editor (`context`): cambia el enfoque según tipo y operación (renta = vida diaria, venta = echar raíz, local = el negocio, terreno = qué construir), mete los datos en frases, menciona 2 o 3 cosas que de verdad hay en Villas (giros de la guía) y puede crecer hasta ~700 caracteres. Voz neutral de tú, nunca primera persona (lo publica el vecino, un broker o Mike).

- **Catálogo** (`routes/catalog.ts`, `lib/catalog.ts`, reglas puras con pruebas en `lib/catalog-core.ts`). Negocios `comercio` con «A domicilio» a Villas (dentro o de vecinos fuera de Villas), y solo lo ven vecinos con cuenta. Lo carga el propio negocio desde su link de modo comercio: «Foto de tu menú» (la IA lo lee con visión, no guarda nada hasta que el negocio revisa y publica) o «Agregar a mano». Después lo mantiene él: «Hoy no hay», precios, secciones. Máximo 120 productos. El vecino toca «Ver catálogo y pedir», marca cantidades, escribe a dónde (se recuerda en el teléfono) y se abre WhatsApp con el pedido escrito y el total aproximado. No hay carrito ni pagos en la app.
- **Fotos del negocio**: el negocio sube o borra las suyas desde su link (`place_photos.uploaded_by = comercio`); siempre quedan al final y la portada la decide el creador. Cada foto nueva le llega como push «foto». Las fotos de casas solo las sube el creador.

- **Fundadores** (`public/fundadores/index.html`, servida en `/fundadores`): presentación + registro. Al terminar, `POST /api/founders/apply` crea su negocio **oculto y «Por revisar»** (`places.pending_review`) con lo que llenaron, y `POST /api/auth/request` lo deja como vecino pendiente. El creador revisa categoría y ubicación, marca «Visible» (eso quita el «Por revisar») y genera su link de comercio.
- **Tu información** (modo comercio, `routes/founders.ts`): el negocio cambia descripción (con «Refinar con IA»), horario, regalo, a domicilio y WhatsApp. Cada cambio guarda antes/después en `place_changes`, le llega al creador como push «cambio» y se puede **deshacer** desde la ficha. Nombre y categoría solo los cambia el creador.

- **Compartir con portada** (`lib/share-page.ts`, reglas puras con pruebas en `lib/share-core.ts`). `/e/<lugar>` lo atiende la API (ruta en `vercel.json`): sirve el mismo `index.html` con etiquetas Open Graph (título, primera frase de la descripción, a domicilio/regalo y la **foto de portada**), así WhatsApp, Facebook e Instagram muestran la vista previa. Dos voces: el negocio comparte desde su modo comercio («Presume tu negocio», `?de` vacío → «Barvaqueros · OrbiTú Villas») y un vecino desde la tarjeta (`?de=vecino` → «Te recomiendan Barvaqueros», y la tarjeta dice «Un vecino de Villas te lo recomienda»). Sin foto usa el ícono.
- **Dueños** (`places.owner_resident_id`, `lib/owners.ts`). El vecino que tiene negocio entra a él desde su cuenta: tiendita arriba en el inicio y «Entrar a …» en Tu cuenta (`POST /api/me/businesses/:id/open` abre la sesión de comercio sin link). El atajo «Modo comercio» del ícono de la app (`/comercio`) entra solo si tiene uno, o deja elegir. Mike puede abrir cualquiera para dar soporte y ve «Salir de este negocio». Se liga por el registro de fundador / «Tengo un negocio» o, si nadie lo ligó, por el mismo WhatsApp (nunca para Mike).
- **Alta de fundador en un paso**: `/fundadores` manda negocio y cuenta de vecino en un solo `POST /api/founders/apply` (`ownerPhone`) → un solo aviso. En Panel → Vecinos, «Aprobar y publicar X» (`POST /api/admin/residents/:id/welcome`) aprueba, publica y arma un solo WhatsApp con su llave y cómo entrar a su negocio. El link de comercio queda solo para otro celular (la caja) o dueños de fuera de Villas.

- **8 categorías por necesidad** (`lib/categories-core.ts`, con pruebas): Antojos, Tu casa, Niños y escuela, Salud y bienestar, Belleza y cuidado, Mascotas, Mandados y Hecho en Villas (+ «Tu lugar en Villas» aparte). Panel → Categorías → «Usar las 8 categorías por necesidad»: propone dónde va cada lugar (por giro, nombre y descripción), corriges y aplicas; las viejas que quedan vacías se borran. Máximo 10 categorías.
- **Ideas tomadas de Web3, sin blockchain**: (1) *prueba de visita*: la recomendación dice si quien recomienda sí fue (visita con credencial); (2) *sellos que no se compran* (`lib/badges-core.ts`): Fundador, Favorito del barrio, Pasa vecinos, Recomendado de verdad (negocios) y Vecino fundador, Explorador, Puente, Voz del barrio (vecinos), calculados de datos reales; (3) *libro abierto* de «Te lo paso» del mes en el modo comercio (`/merchant/ledger`, sin nombres de vecinos); (4) *consenso*: sin resultados dice cuántos vecinos más lo buscaron, y Panel → Búsquedas muestra «Qué falta en Villas» (`lib/missing-core.ts`).

- **Temporadas (primer experimento: Navidad)**, `src/components/temporadas/Navidad.tsx` + `navidad.css`. Del 12 dic al 6 ene (hora CDMX) aparece una estrella amarilla en el cielo del inicio; tocarla prende ~9 s de foquitos, nieve, trineo y el neón rojo/verde, y se apaga solo. Suena «Jingle Bells» (dominio público) en campanitas sintetizadas, solo al tocar la estrella (`tonada.ts`). Prueba fuera de temporada con `?navidad=1`. Apagar: `NAVIDAD_ACTIVA = false`.

## Cómo se escribe en OrbiTú

- Español de México, de tú con todos (vecinos, visitantes, comercios, quien ofrece casa).
- Frases cortas, como se platican. Nada de etiquetas tipo portal («3 rec · 2 baños · 180 m²»): los datos van en una frase.
- Si un texto no ayuda a decidir o a actuar, se quita. Se nombra a Mike, nunca «el creador».

## Gotchas

- Sin «pedir para recoger»: el contacto es solo WhatsApp y la etiqueta de domicilio. La columna `places.pickup` queda en la base sin usarse en pantalla.

- En pantalla se dice «lugares» y «categorías»; en el código siguen llamándose `places` y `constellations` (no renombrar tablas ni rutas).

- Mapa: teselas de OpenStreetMap en su versión clara (uso ligero con atribución). No se invierten a oscuro: calle y fondo quedaban del mismo negro. Si el tráfico crece, cambia `TILE_URL` en `RadarMap.tsx` por un proveedor con plan.
- La llave de `/llave/<token>` es de un solo uso: para probar dos veces, genera otra.

- Tras editar `openapi.yaml`, corre codegen; si no, los tipos del frontend y la validación del backend quedan desfasados.
- El límite de intentos vive en la tabla `rate_limits` (sirve igual en Replit y en Vercel). Si pruebas muchas llaves falsas desde tu IP, te bloqueas 15 minutos.
- Cambios al esquema: se aplican solos al desplegar (ver «Despliegue en Vercel»). Las migraciones deben ser compatibles hacia atrás (agregar columnas nullable, no borrar ni renombrar), porque durante unos segundos conviven el código viejo y la base nueva.
- Borrar una visita en Panel → Visitas también borra el pase que generó o canjeó (limpieza de pruebas).
- Al editar un lugar se borra su embedding y se recalcula en segundo plano; si OpenAI falla, el lugar sigue encontrándose por palabras.
- Los sinónimos del buscador están en `search-core.ts` (`SYNONYMS`). Amplíalos con lo que aparezca en "Búsquedas sin resultado".

## Pointers

- Ver el skill `pnpm-workspace` para la estructura del monorepo.
