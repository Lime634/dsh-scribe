<p align="center" dir="ltr">
  <a href="../../README.md">English</a> ·
  <a href="../../README.zh-CN.md">简体中文</a> ·
  <a href="README.ar.md">العربية</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.ru.md">Русский</a> ·
  <b>Español</b> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <img src="../../icon.svg" width="72" height="72" alt="dsh-scribe">
</p>

<h1 align="center">dsh-scribe</h1>

<p align="center">
  Convierte conversaciones y documentos en <strong>paquetes de conocimiento OKF entregables</strong><br>
  <sub>Plugin de DeepSeek Harness · citas literales · conceptos inmutables · panel primero</sub>
</p>

<p align="center">
  <a href="https://github.com/Lime634/dsh-scribe/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Lime634/dsh-scribe/ci.yml?branch=main&style=flat-square&label=CI"></a>
  <a href="https://github.com/Lime634/dsh-scribe/releases"><img alt="Release" src="https://img.shields.io/github/v/release/Lime634/dsh-scribe?style=flat-square"></a>
  <a href="../../LICENSE"><img alt="License: MIT" src="https://img.shields.io/github/license/Lime634/dsh-scribe?style=flat-square"></a>
  <a href="../../package.json"><img alt="Node >= 20" src="https://img.shields.io/badge/node-%E2%89%A520-339933?style=flat-square"></a>
  <a href="https://www.deepseek.com/harness/"><img alt="DeepSeek Harness plugin" src="https://img.shields.io/badge/DeepSeek%20Harness-plugin-4b6bfb?style=flat-square"></a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/dashboard-dark.png">
    <img src="../assets/dashboard-light.png" width="100%" alt="Panel de dsh-scribe: composición de paquetes, estado de proyectos, salida de sesión y registro de influencia">
  </picture>
</p>

<p align="center"><sub>Panel: composición de paquetes, estado de proyectos, salida de sesión y registro de influencia. Captura de una biblioteca local real; la ruta se muestra como <code>~/okf-lib</code>.</sub></p>

## Por qué dsh-scribe

Las conclusiones, especificaciones y procedimientos reproducibles que surgen en una conversación suelen desaparecer al terminar la sesión. dsh-scribe los escribe como entradas que la siguiente persona —o el siguiente agente— puede leer, y cada afirmación se puede rastrear hasta su origen.

No es «memoria automática» ni inyecta conocimiento en el contexto. Hace tres cosas: leer eventos, escribir paquetes y mostrarlos a las personas.

- **Citas literales**: una afirmación debe coincidir con una subcadena contigua del origen, o se descarta. Los casos entre idiomas (origen en inglés, afirmación en chino) se degradan a advertencias.
- **Conceptos inmutables**: solo existen las decisiones añadir / retirar / sin cambios; el historial va a `log.md` y nunca se sobrescribe.
- **Recuperación explícita**: por defecto no se inyecta nada en el contexto; al activarla solo se añade un pequeño puntero a la biblioteca, nunca el cuerpo de las entradas.

## Funciones

- 🧠 **Destilación de conversaciones**: solo los mensajes nuevos después del cursor, por segmentos; se puede pausar y reanudar.
- 📄 **Ingesta de documentos / URL**: los documentos largos se dividen; `--span` extrae por identificadores de frase y el código copia la cita.
- 🔒 **Puerta de cita literal**: cada afirmación extraída debe encontrarse palabra por palabra en el origen.
- 🧱 **Conceptos inmutables**: añadir / retirar / sin cambios, registrado en `log.md`.
- 🪟 **Panel primero**: búsqueda, revisión de salud, gestión de paquetes y estimación de costes sin comandos.
- 🌳 **Vista de árbol**: paquete → tipo → tema → entrada, con recursos totalmente integrados.
- 📊 **Panel de control**: composición de paquetes, avance de proyectos, salida de sesión, cronología y registro de influencia.
- 🧩 **Blueprints y casos**: caso → blueprint → relleno → plan → aceptación, compartido por comandos y herramientas.
- 🛠️ **Comandos y herramientas**: dos comandos (`/scribe`, `/blueprint`) y 13 herramientas `scribe_*`.
- 🪶 **Sin dependencias de ejecución**: solo módulos nativos de Node; Node ≥ 20.

## Demostración

### Panel lateral

<p align="center">
  <img src="../assets/panel-views.gif" width="340" alt="Panel lateral: cambio entre Resumen, Proyectos, Búsqueda y Fuentes">
  <br><sub>Resumen → Proyectos → Búsqueda → Fuentes (datos de demostración; GIF en bucle)</sub>
</p>

| Vista | Función |
|---|---|
| Resumen | Tamaño del paquete, revisión de salud, entrada de destilación, activación de recuperación |
| Proyectos | Casos, blueprints y estado de proyectos por paquete; avanzar, abrir, exportar y eliminar en el lugar |
| Búsqueda | Búsqueda en la biblioteca y distribución de resultados |
| Fuentes | Activación / desactivación de paquetes, cuerpo de casos, confirmación humana |

Las filas de proyecto no muestran una pared de botones: solo tres entradas —«Avanzar / Hecho», «Abrir» y «Más»—; el resto va al menú.

<p align="center">
  <img src="../assets/panel-projects.png" width="340" alt="Fila de proyecto y menú Más: plan, informe, aceptación, introducir resultados, exportar y eliminar">
</p>

### Panel de control y vista de árbol

El panel de control es una página independiente en `/okf/dash`, renderizada con los mismos datos que el panel lateral. `/scribe viz` convierte un paquete en HTML autocontenido: paquete → tipo → tema → entrada, sin CDN ni red.

<p align="center">
  <img src="../assets/tree.png" width="720" alt="Vista de árbol: paquete de conocimiento de diseño de interfaz, exploración por tipo y tema">
</p>

## Inicio rápido

El plugin no se publica en npm; la raíz del repositorio es la raíz del plugin. En DSH, abre **Plugins → Instalar** y usa una de estas direcciones:

| Método | Dirección | Para qué |
|---|---|---|
| Commit de Git | `github:Lime634/dsh-scribe#<SHA del commit>` | Fijar un commit concreto |
| Tarball de release | `file:/ruta/absoluta/dsh-scribe-<versión>.tgz` | Sin conexión o intranet |
| Directorio local | `link:/path/to/dsh-scribe` | Modificar el código |

```jsonc
{
  "dependencies": { "dsh-scribe": "link:/path/to/dsh-scribe" },
  "dsh": { "profile": { "bundles": ["dsh-scribe"] } }
}
```

El archivo `dsh-scribe-<versión>.tgz` de la página de Releases se genera con `npm pack`; contiene solo lo que el plugin necesita en ejecución. Tras instalarlo, el panel **Conocimiento** aparece en la barra lateral derecha.

## Uso

| Comando | Función |
|---|---|
| `/scribe run` | Leer mensajes nuevos → extraer afirmaciones (citas literales) → deduplicar → escribir en el paquete |
| `/scribe ingest <archivo\|URL> [--span]` | Destilar un documento en el mismo paquete |
| `/scribe ask <tema>` | Buscar en la biblioteca: número de resultados, tipos, títulos candidatos |
| `/scribe eval` | Evaluación fija de búsqueda de 36 preguntas (con conjunto de validación) |
| `/scribe lint [deliver]` | Comprobar conformidad del paquete y fugas de información local |
| `/scribe viz [paquete]` | Renderizar el paquete como árbol y abrirlo en el navegador |
| `/scribe verify <ruta>` / `/scribe why <ruta>` | Confirmación humana; mostrar la cita original |
| `/scribe lib …` / `/blueprint …` | Gestionar paquetes; casos, blueprints, planes y aceptación |

Las herramientas de escritura solo previsualizan por defecto; añade `write` / `--write` para guardar.

## Un caso real

La remodelación del panel lateral y del panel de control de dsh-scribe siguió este mismo flujo de trabajo:

| Etapa | Resultado |
|---|---|
| Casos | 9 casos de interfaz: Carbon SideNav, Linear con teclado primero, patrones de panel, etc. |
| Blueprint | `panel-remake`: 6 ranuras, del inventario y el modelo de navegación a la aceptación de doble vía |
| Aceptación | 6/6 ranuras aprobadas; 24/24 tareas de interacción aprobadas |
| Resultado | Cuatro vistas, fila de acciones de 3 entradas, navegación por secciones, container queries |

Los casos y blueprints viven en la biblioteca local (`~/okf-lib/packs/ui-design/`) y no se distribuyen con el plugin.

## Cómo funciona

```text
conversación / documento
   │
   ├─ segmentación (límite de tokens, con solapamiento)
   ├─ extracción (la única llamada al modelo)
   ├─ puerta de cita literal (se descarta si no hay coincidencia contigua)
   ├─ deduplicación (mismo origen + afirmación similar)
   └─ añadir / retirar / sin cambios → escribir paquete → reconstruir index.md / log.md
```

El presupuesto se calcula antes de cada llamada; si no alcanza, el proceso se detiene, confirma los segmentos terminados y ofrece «subir el límite» o «ejecutar los primeros N segmentos».

## Desarrollo

Node ≥ 20, sin dependencias de ejecución.

```bash
npm test        # suite completa con el test runner nativo de Node
```

La CI ejecuta la misma suite en Node 20 / 22 / 24 y comprueba el contenido de `npm pack`. Las opciones están documentadas en [`cordis.patch.yml`](../../cordis.patch.yml).

## Contribuir

- Lee [CONTRIBUTING.md](../../CONTRIBUTING.md) antes de contribuir.
- Informa de problemas de seguridad en privado según [SECURITY.md](../../SECURITY.md).
- Al participar aceptas [CODE_OF_CONDUCT.md](../../CODE_OF_CONDUCT.md).

## Licencia

[MIT](../../LICENSE)
