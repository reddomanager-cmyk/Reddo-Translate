# Reddo Translate V4 — Ollama + Netlify + Supabase

Traductor web de equipo. Registro **Local marcado** por defecto, 23 opciones de español (incluidos neutro, Colombia paisa y Bogotá), inglés general/EE. UU./Reino Unido, detección de idioma de origen, traducción automática y copia rápida. La interfaz no guarda historial ni registra textos en el backend. El modelo recibe el texto para traducirlo; su conducta y el tratamiento de datos dependen de la infraestructura y del proveedor seleccionado.

## Publicación recomendada: Netlify + Ollama Cloud

Netlify aloja la interfaz y seis Functions. Supabase guarda trabajadores, contadores y perfiles personales. Ollama ejecuta el modelo por su API nativa. No se ejecuta Ollama dentro de Netlify. No hace falta que una computadora personal permanezca encendida ni instalar nada en las computadoras de los trabajadores.

1. Descomprime el ZIP. Crea un repositorio **privado** en GitHub y sube el contenido descomprimido a su raíz (incluye `netlify.toml`, `netlify/`, `lib/`, `public/`, `supabase/`, `package.json`). No subas claves ni archivos `.env`.
2. En https://app.netlify.com/ crea un proyecto mediante **Import an existing project** y selecciona ese repositorio. No reemplaces el proyecto de la página principal de Reddo: crea uno independiente. El archivo `netlify.toml` define `public` como directorio de publicación y `netlify/functions` como directorio de funciones. No requiere comando de build. No uses un deploy manual que solo suba los archivos estáticos de `public`.
3. En https://ollama.com/settings/keys crea una API key de Ollama Cloud. Verifica que tu cuenta tenga acceso al modelo y cuota disponible. La API cloud puede requerir un plan o créditos. No pegues la clave en el chat ni en el código fuente.
4. Crea un proyecto en https://supabase.com/dashboard (o usa uno autorizado). En SQL Editor ejecuta el archivo `supabase/setup.sql` completo. Verifica que la Data API esté habilitada para el esquema `public`. Las tablas y la función se restringen a `service_role`; RLS activo y sin permisos públicos. Copia la URL del proyecto y una clave secreta del panel de API Keys. En el proyecto Netlify entra en Project configuration > Environment variables. Añade estas variables con alcance Functions (o todos los alcances si tu plan no permite seleccionar), contexto Production:
   - `OLLAMA_API_KEY`: tu clave de Ollama.
   - `SUPABASE_URL`: URL HTTPS del proyecto (`https://<ref>.supabase.co`).
   - `SUPABASE_SECRET_KEY`: clave secreta del servidor (`sb_secret_...`, o service_role legacy). Nunca en el frontend.
   - `ADMIN_KEY`: genera 32 bytes aleatorios con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Solo tú debes tenerla.
   - `OLLAMA_MODEL`: `gemma4:31b` (valor inicial configurable; ver catálogo cloud de tu cuenta). Esta elección es un punto de partida, no un benchmark.
5. Despliega o vuelve a desplegar desde Deploys para aplicar las variables. Abre la URL `.netlify.app` que Netlify te asigne, abre `/admin`, introduce tu `ADMIN_KEY`, crea un trabajador y copia su código. Abre el traductor en otra ventana, introduce ese código y prueba con mensajes cortos. Cambia a Colombia, Medellín, México y Argentina para comprobar diferencias. La calidad y velocidad de las traducciones deben validarse con el modelo real.
6. En Domain management > Production domains > Add a domain, añade `translate.reddotalent.com`. Si el DNS se gestiona externamente, agrega **CNAME**, host `translate`, valor el hostname real `.netlify.app` asignado en el paso anterior. No cambies los registros del dominio principal, `www`, MX ni los nameservers. Si Netlify gestiona el DNS, sigue sus instrucciones de verificación. Espera a que el panel confirme el dominio y HTTPS antes de distribuirlo.
7. Agrega un enlace «Reddo Translate» en la sección de herramientas del sitio principal, apuntando a `https://translate.reddotalent.com`. La app es un proyecto independiente del sitio principal. Si quieres usar `/translate` en vez de un subdominio, hay que adaptar las rutas del proyecto principal y evitar colisiones con `/api/translate` y `/api/config`.

Documentación oficial:
- https://docs.ollama.com/quickstart
- https://docs.ollama.com/capabilities/streaming
- https://docs.netlify.com/build/functions/environment-variables/
- https://docs.netlify.com/manage/domains/configure-domains/configure-external-dns/

## Alternativa: Ollama en infraestructura propia

Para ejecutar realmente un modelo local, instala Ollama en un servidor GPU separado, descarga `qwen3.5:9b` (o el modelo que hayas probado) y mantenlo activo. Para desarrollo local se admite `http://127.0.0.1:11434`; Netlify no puede usar ese localhost remoto. En producción configura un gateway HTTPS con autenticación, que valide el bearer token y reenvíe `/api/chat` a Ollama en una red privada; nunca expongas Ollama directamente sin protección. Define `OLLAMA_BASE_URL` (URL base HTTPS, sin `/api/chat`), `OLLAMA_API_KEY` (token del gateway) y `OLLAMA_MODEL` en Netlify. Este proyecto incluye el cliente compatible, no el servidor GPU ni el gateway. Si usas un modelo que no acepta `think:false`, comprueba compatibilidad antes de cambiarlo.

## Pruebas locales

Necesitas Node.js 22+. En la raíz ejecuta `npm test` (sin dependencias, sin llamadas reales a Ollama). Para simular Netlify instala/ejecuta el CLI `npx netlify-cli dev` con tus variables de entorno configuradas; utiliza `.env` local si tu entorno lo admite. No publiques ese archivo. Puedes usar Ollama Cloud o el motor local con las variables anteriores.

## Léxico y comportamiento

`lib/dialects.mjs` contiene perfiles y ejemplos orientativos por país. En Local marcado, «Hey babe» puede quedar «Quiubo, mor» (Colombia), «Qué onda, amor» (México), «Hola, amor» (Argentina), «Epa, mi amor» (Venezuela). El modelo debe preservar la intención y la intensidad, no añadir afecto, insultos o frases. No existe un único dialecto por país; las opciones son aproximaciones editables. La fidelidad real depende del modelo. Los ejemplos no son respuestas preprogramadas.

## Rendimiento y seguridad

- API nativa `/api/chat` con streaming; se van mostrando los tokens sin esperar al final. `think:false`, temperatura baja y espera automática de 400 ms después de escribir/pegar. La interfaz cancela la solicitud anterior al modificar el mensaje.
- El límite de entrada es 8000 caracteres y el timeout del cliente servidor es 24 s. Las funciones tienen límites adicionales de plataforma; los párrafos largos pueden requerir dividirse. No hay garantía de latencia ni de traducción ilimitada.
- Cada trabajador tiene un código aleatorio de 128 bits, guardado como SHA-256. Se muestra completo solo al crearlo o regenerarlo. El navegador conserva el código durante la sesión; el backend lo comprueba en cada solicitud. La revocación impide nuevas traducciones, no cancela las que ya estaban autorizadas. La clave de administrador permanece en memoria de la pestaña; no se guarda en Supabase. Las claves de servicio y Ollama quedan exclusivamente en Functions. El límite diario se reserva de forma atómica antes de llamar a Ollama. Se cuentan solicitudes aceptadas, incluso canceladas o fallidas; reinicio a las 00:00 UTC (19:00 en Ecuador el día anterior). No existe un límite global ni auditoría histórica por día, ni vinculación a dispositivos; configurar protección de tráfico, alertas de gasto y rotar códigos compartidos o comprometidos. El listado admite hasta 1000 trabajadores.
- Ollama Cloud procesa mensajes externamente. Para control completo de infraestructura, usa servidor propio; ningún modelo garantiza traducir todo sin errores o rechazos.
- Estado: ejecuta `npm test` para verificar las pruebas de handlers con Ollama y Supabase simulados. El SQL no se ha ejecutado en una base real. Pendiente prueba real en Netlify, con las cuentas de Ollama y Supabase y con el DNS del dominio. No se han cambiado servicios ni registros reales.

## Panel de administración

Ruta `/admin`. Genera códigos individuales, asigna nombre y dialecto inicial, modifica límites y caducidad, suspende, reactiva, regenera o elimina. Regenerar invalida el código anterior; eliminar borra también sus contadores y perfiles. Los trabajadores pueden cambiar su dialecto en el traductor. Para reasignar el dialecto inicial, se aplica en el próximo inicio de sesión. No se guardan textos traducidos ni originales en la tabla. El administrador solo ve contadores y última actividad. Antes de distribuir: prueba código correcto/incorrecto, límite diario de 1, suspensión con sesión abierta, regeneración y acceso con código anterior, y verifica el rendimiento real.

## Perfiles de traducción (V4)

Toda la interfaz (incluidos avisos, panel de administrador y etiquetas de idiomas) está en inglés. Tras iniciar sesión, el trabajador pulsa **New profile** y asigna un alias, por ejemplo `Ru`, dialecto, registro, equivalencias de palabras y notas de estilo. Al elegir el perfil en **Translation profile**, se aplica automáticamente el dialecto y registro guardados. El perfil se recupera en el servidor y se comprueba que pertenece al trabajador autenticado en cada traducción. Editar y eliminar son operaciones exclusivas del propietario. Se pueden guardar hasta 100 perfiles por trabajador (límite de aplicación, no atómico). No hay perfiles compartidos; pueden acceder desde otro dispositivo con su código. Al rotar el código conserva sus perfiles.

**Analyze language sample with Ollama** permite pegar ejemplos autorizados y sin datos personales (30–6000 caracteres). Genera sugerencias de dialecto, glosario y estilo, no una identificación de nacionalidad; las sugerencias requieren revisión y guardado explícito. No hay aprendizaje automático a partir de cada conversación. Las muestras y traducciones se envían al motor, pero no se guardan en esta app; el glosario y notas confirmados sí se almacenan. La privacidad del proveedor externo debe revisarse. El análisis cuenta como una solicitud del límite diario. Cada traducción con perfil añade una consulta a Supabase; la latencia real debe medirse.

**Migración desde V3:** vuelve a ejecutar `supabase/setup.sql` completo en el SQL Editor de tu proyecto existente antes de desplegar V4. La transacción conserva trabajadores y contadores, crea `reddo_profiles` y reemplaza la función de autorización para devolver el identificador interno del trabajador; no modifica los códigos existentes. No ejecutes en otro proyecto sin verificar. Prueba el acceso y aislamiento con dos trabajadores, crea y edita un perfil, verifica que otro trabajador no puede acceder y que el código nuevo tras rotación conserva el perfil.
