# Instalar Clonador (versión 1.8.0)

> Esta guía también existe en otros idiomas: [Português](INSTALAR.md) y [English](INSTALL.md).

Este paquete trae la app completa con **Pesquisa** 1.13.0. Otros módulos llegan en zips separados y se instalan encima, sin tocar lo que ya existe.

## Lo que necesitas tener

| Elemento | Versión | Cómo comprobar |
|---|---|---|
| Node.js | 22 o superior | `node -v` |
| pnpm | 11 | `pnpm -v` (si falta: `corepack enable`) |
| Docker | cualquier versión actual | `docker -v` |

Docker sirve solo para ejecutar la base de datos (Postgres 17) en un contenedor aislado. Si ya tienes un Postgres 17, puedes usarlo: salta el paso 4 y apunta `DATABASE_URL` en el `.env` hacia él.

## Instalar, paso a paso

Cada paso tiene el comando exacto y el resultado esperado.

1. Descomprime el zip en una carpeta propia. Evita carpetas dentro de iCloud, Dropbox u OneDrive.

```bash
unzip clonador-base-1.8.0.zip -d clonador && cd clonador
```

2. Crea el archivo de configuración. No hace falta completar nada: las claves de los servicios se agregan después, dentro de la app.

```bash
cp .env.example .env
```

3. Instala las piezas que usa la app. Resultado esperado: termina sin errores en 1 a 3 minutos.

```bash
pnpm install
```

4. Inicia la base de datos. Resultado esperado: `docker ps` muestra `clonador-postgres` con el puerto `127.0.0.1:5433`.

```bash
pnpm db:subir
```

5. Inicia la app. Las tablas de la base de datos se crean solas en este arranque. Resultado esperado: la terminal muestra `[módulos] instalados: ...` y `Clonador: API em http://127.0.0.1:3310/api` (el servidor escribe estas líneas en portugués).

```bash
pnpm dev:all
```

6. Abre http://localhost:5310 en el navegador. La pantalla inicial es **Nuevo pedido**.

7. Pega tus claves en **Configuración** (los módulos de este paquete usan: OpenRouter, Apify, Jev (opcional)).

8. Comprueba la instalación:

```bash
pnpm modulo verificar
```

Todas las líneas deben empezar con ✓, y el comando termina con "Todo en orden.".

## Instalar otro módulo después

Cada módulo viene en un zip con su propia guía de instalación, en portugués, inglés y español (`INSTALAR.md`, `INSTALL.md` y `INSTALAR.es.md`, en la carpeta `docs/modulos/<id>/`). La forma rápida es:

```bash
pnpm modulo instalar caminho/do/zip-do-modulo.zip
```

Después reinicia el servidor (`Ctrl+C` y `pnpm dev:all`). Cuando todo sale bien, la última línea del comando es: "Siguiente paso: reinicia el servidor (Ctrl+C y pnpm dev:all). Las tablas nuevas se crean solas."

## Comandos útiles

| Comando | Para qué sirve |
|---|---|
| `pnpm modulo listar` | Muestra los módulos instalados y si están íntegros. |
| `pnpm modulo verificar [id]` | Comprueba archivos, dependencias y base de datos de un módulo (o de todos). |
| `pnpm modulo instalar <zip>` | Instala o actualiza un módulo a partir del zip. |
| `pnpm modulo remover <id>` | Quita un módulo. Sus datos siguen en la base de datos. |
| `pnpm typecheck`, `pnpm lint`, `pnpm test` | Comprobaciones de calidad del código. |

## Idioma del comando

El comando `pnpm modulo` habla el idioma de tu terminal (portugués, inglés o español). Para cambiarlo, usa `--idioma pt`, `--idioma en` o `--idioma es` (por ejemplo, `pnpm modulo listar --idioma en`), o define la variable `CLONADOR_IDIOMA`.

## Si usas Claude Code o Codex

Abre la carpeta del proyecto en el agente y pide: "Sigue el INSTALAR.es.md de este proyecto, paso a paso, y dime el resultado de cada paso." Todos los pasos de arriba son comandos exactos, así que el agente no necesita adivinar nada.

## Si algo sale mal

| Lo que aparece | Qué hacer |
|---|---|
| `A porta 3310 já está em uso` (el servidor lo escribe en portugués) | Otro programa usa el puerto. Cambia `PORT` en el `.env` (y `API_URL` al ejecutar la pantalla). |
| `ECONNREFUSED 127.0.0.1:5433` | La base de datos no está en marcha. Ejecuta `pnpm db:subir` y espera 5 segundos. |
| `Cannot find module` | Las piezas no están instaladas. Ejecuta `pnpm install`. |
| La pantalla se abre pero no carga nada | El servidor no arrancó. Mira la terminal del `pnpm dev:all`: la primera línea de error dice el motivo. |
