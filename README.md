# EY! Streaming · Estudio

Plataforma React + TypeScript, con servidor Node.js/Express y persistencia Supabase. Español, mobile first, claro/oscuro. No contiene fixtures, usuarios ficticios ni almacenamiento local de contenido. localStorage solo conserva el tema; Supabase Auth gestiona su sesión.

## Inicio local

Requiere Node.js 22 o superior.

1. `npm install`
2. Copiar `.env.example` a `.env`.
3. Completar `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. Nunca utilizar service_role ni una clave secreta en VITE_*.
4. Ejecutar `supabase/schema.sql` una sola vez en un proyecto vacío desde SQL Editor. Es un esquema de instalación, no una migración ya aplicada. Revisarlo antes de usar un proyecto con tablas existentes.
5. Crear una cuenta en Authentication > Users. El trigger genera su perfil con rol usuario y sin acceso a programas. Para cuentas preexistentes se debe insertar su perfil con el mismo UUID de auth.users.
6. Desde SQL Editor, ejecutar `update public.profiles set role='administrador' where id='<UUID de tu cuenta>';`. No se promueve automáticamente al primer visitante.
7. `npm run dev`. Para Node en producción: `npm run build` y `npm start`.

La URL y la clave pública se incorporan durante el build: volver a compilar cuando cambien. El despliegue estático también usa Supabase directamente con RLS; el servidor Node sirve el mismo build y `/api/health` para un hosting Node.

## Uso

El administrador crea programas y cuentas Auth; Equipo permite asignar roles y programas. Los operadores editan los programas a los que pertenecen; usuarios tienen lectura de esos programas. Administradores pueden acceder a todos. Los permisos se aplican en PostgreSQL, no solo en la interfaz.

- Inicio con totales reales y agenda según vencimientos.
- Tareas con descripción, prioridad, responsable, links, documento asociado y adjuntos. Cambio de estado con selector accesible en móvil y arrastre en escritorio.
- Calendario mensual y filtrado por programa/búsqueda.
- Documentos con edición de texto plano y relación con tareas (no edición colaborativa enriquecida en esta versión).
- Programas con descripción, color, lineamientos, logos, media kits y materiales en bucket privado.
- Notificaciones internas de asignación y cambios de estado, marcación como leídas. No incluye push ni email.
- Tema claro/oscuro y sesión por email/contraseña.

Los responsables deben tener acceso al programa. Documento, tarea y adjunto deben pertenecer al mismo programa. Los archivos tienen un máximo de 20 MB y se abren mediante URL firmada por 60 segundos. Los usuarios de lectura solo ven tareas y materiales de programas autorizados; no hay todavía permisos independientes por documento o sección.

## Conexión verificada

El entorno local está configurado en `.env`. `.env.example` contiene solo la plantilla sin credenciales. El acceso inicial del administrador está en `.env.admin.local`, excluido de Git. Cambiar la contraseña desde Configuración tras ingresar.

Se instalaron las siete tablas con RLS, el bucket privado `materials` (20 MB) y Realtime para las siete tablas. Se verificaron el inicio de sesión real del administrador, la lectura de todas las tablas y el acceso al bucket. No se cargaron programas, tareas ni documentos de ejemplo. Las pruebas de aislamiento de permisos corren solo en una base local en memoria (`npm test`).

Para iniciar desde la raíz: `npm run dev`. Reiniciar Vite después de cambiar `.env`.

## NVIDIA NIM desde Python

El cliente compatible con OpenAI está instalado en un entorno virtual local. Para ejecutar el ejemplo en PowerShell:

1. Activar el entorno con `.\.venv\Scripts\Activate.ps1`.
2. Definir la clave con `$env:NVIDIA_API_KEY = "tu-clave"`.
3. Ejecutar `python nvidia_chat.py`.

Para recrear el entorno: `python -m venv .venv` y `python -m pip install -r requirements.txt`. La clave es secreta y no debe llevar el prefijo `VITE_`, porque esas variables se envían al navegador.

## Alcance de esta base

No se incluyen borrado de contenido, editor colaborativo enriquecido, invitaciones por email desde la aplicación, ni permisos por vistas individuales. Las cuentas se provisionan desde Supabase Auth. No es un sistema multiempresa: el proyecto representa exclusivamente EY! Streaming.
