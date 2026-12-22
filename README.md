# Modas Vanina

Catálogo online **sin precios**, con panel de administración, para Modas Vanina: un comercio de San Rafael (Mendoza) que vende indumentaria, perfumería, cremas, tuppers y variedades. Está en uso: **[modasvanina.tarctech.com](https://modasvanina.tarctech.com)**.

## Para quién es y qué resuelve

La tienda no vende online: cierra las ventas conversando. Por eso no hay carrito ni pagos, y todo el recorrido termina en WhatsApp.

- **Clientas y clientes:** miran el catálogo por categoría, buscan, abren la ficha de un producto, arman una lista y la mandan por WhatsApp con el mensaje ya redactado.
- **La dueña (sin perfil técnico):** carga productos con fotos, genera la descripción con IA, los oculta o muestra, arma ofertas para la home, ve qué productos generan más consultas y publica en Facebook e Instagram desde el panel.

## Stack

| Área | Tecnología |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript estricto |
| UI | Tailwind CSS, Framer Motion, `next-themes`, componentes propios |
| Datos y auth | Supabase (Postgres con Row Level Security) |
| Imágenes | Cloudinary (subida firmada) |
| Descripciones | Groq (modelo con visión) |
| Redes | Meta Graph API (Facebook Page e Instagram Business) |
| Formularios | `react-hook-form` y `zod` |
| Tests | Vitest |
| Hosting | Vercel |

## Levantarlo en modo demo

No hace falta ninguna cuenta ni clave. Requiere Node 20.19+ o 22.12+.

```bash
git clone https://github.com/Tomas-Romero/Modas_Vanina.git
cd Modas_Vanina
npm install
npm run dev
```

Sitio en [localhost:3000](http://localhost:3000), panel en [localhost:3000/admin](http://localhost:3000/admin) (en demo entra con cualquier email y contraseña).

En modo demo (sin `.env.local`):

- Los productos y ofertas son de muestra y viven en memoria: los cambios se pierden al reiniciar.
- Las fotos se previsualizan localmente, sin subirse.
- "Generar con IA" devuelve un texto marcado como muestra.
- No se publica nada en redes.

## Conectar servicios reales

Copiá `.env.example` a `.env.local` y completá solo lo que necesites; cada variable está explicada ahí.

1. **Supabase:** creá un proyecto y corré en el SQL Editor, en orden, `supabase/migrations/0001_init.sql` y `0002_product_inquiries.sql`.
2. **Desactivá el registro de usuarios** (*Authentication → Sign In / Providers → Allow new users to sign up*) y creá a mano la cuenta administradora. Es obligatorio: todo usuario autenticado tiene permisos de administración.
3. **Cloudinary, Groq y Meta:** cargá las claves. Para Meta, la cuenta de Instagram tiene que estar vinculada a la Página de Facebook.

> No despliegues con claves reales de Cloudinary, Groq o Meta sin Supabase configurado: sin Supabase el panel queda abierto, porque es el modo demo.

## Decisiones de arquitectura

- **Modo demo por integración.** Cada servicio externo revisa sus variables y, si faltan, usa un comportamiento de muestra. Permite desarrollar y mostrar el proyecto sin cuentas; el costo es la advertencia de arriba.
- **Permisos en dos capas.** Las políticas RLS de Postgres deciden qué puede leer y escribir cada rol (los anónimos no ven productos ocultos). Además, las Server Actions y las rutas API del panel verifican la sesión, porque RLS no protege a Cloudinary, Groq ni Meta.
- **Secretos solo en el servidor.** El navegador recibe como mucho una firma de subida: la foto va directo a Cloudinary sin que el `api_secret` salga del servidor.
- **Server Actions para el CRUD; rutas API solo para firma e IA**, que se llaman a mitad de un formulario.
- **Se guarda la URL completa de Cloudinary** y un loader propio de `next/image` agrega formato, calidad y ancho, sin dependencias extra.
- **No se confía en el "OK" de Meta.** Después de publicar se vuelve a consultar la publicación; si no aparece, se informa el error. Antes de publicar, el panel muestra a qué cuenta va.
- **La ficha de producto vive en la URL** (`?producto=<id>`): se puede compartir y el botón atrás la cierra.
- **Sin `loading.tsx`.** Con Next 16.3.3 dejaban colgadas en desarrollo las páginas que usan `useSearchParams`; el estado de carga se maneja en el cliente.

## Tests y comandos

```bash
npm test             # Vitest
npm run lint         # ESLint
npx tsc --noEmit     # tipos
npm run build        # build de producción
```

Los tests cubren la normalización y validación de productos, la búsqueda, qué se muestra u oculta, la vigencia y el orden de las ofertas, el prompt y los errores de la IA, y la publicación en redes. No usan credenciales ni red.

## Estructura

```
app/(site)/          sitio público
app/admin/           panel (productos, ofertas, estadísticas)
app/api/             firma de Cloudinary y descripción por IA
components/          UI
lib/data/            acceso a datos, con datos de muestra sin Supabase
lib/{supabase,cloudinary,groq,meta}/   integraciones
tests/               tests de lógica de negocio
supabase/migrations/ esquema y políticas RLS
proxy.ts             redirige /admin/** sin sesión
```

## Despliegue

En Vercel, conectando el repositorio y cargando las mismas variables, más `NEXT_PUBLIC_SITE_URL` con el dominio final. Cada push a la rama de producción genera un deploy.

## Autor

Diseñado y desarrollado por [Tomas Romero](https://www.linkedin.com/in/tomas-agustin-romero/).
