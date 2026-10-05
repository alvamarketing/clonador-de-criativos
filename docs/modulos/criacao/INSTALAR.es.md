# Instalar el módulo Criação (versión 1.3.1)

> Esta guía también existe en otros idiomas: [Português](INSTALAR.md) y [English](INSTALL.md).

Crea tus propias piezas a partir de lo que encontró la Investigación: marcas y materiales, textos nuevos, imágenes y la lista de creatividades.

## Antes de empezar

- El Clonador base ya está instalado y se abre en el navegador en http://localhost:5310.
- Este módulo necesita: **Pesquisa**. Para ver qué ya está instalado, ejecuta `pnpm modulo listar`.
- El módulo **Pesquisa** debe estar en la versión **1.9.0** o más nueva. Si el tuyo es más antiguo, instala primero su zip nuevo.
- Este módulo necesita el núcleo **1.7.0** o más nuevo (la versión que está en `package.json`).
- Claves que usa: OpenRouter. Pegas cada una en Configuración, dentro de la app.
- El archivo que recibiste se llama `clonador-modulo-criacao-1.3.1.zip`. Guárdalo fuera de la carpeta del proyecto.
- El comando `pnpm modulo` habla el idioma de tu terminal (portugués, inglés o español). Para cambiarlo, usa `--idioma pt`, `--idioma en` o `--idioma es` (por ejemplo, `pnpm modulo listar --idioma en`), o define la variable `CLONADOR_IDIOMA`.

## Instalar, opción automática (recomendada)

1. Abre la terminal en la carpeta del proyecto (la carpeta que tiene el `package.json`).
2. Ejecuta esto (cambia la ruta por el lugar donde guardaste el zip):

```bash
pnpm modulo instalar ~/Downloads/clonador-modulo-criacao-1.3.1.zip
```

3. El comando revisa el zip, copia los archivos a los lugares correctos y termina con la lista de verificación. Todas las líneas deben empezar con ✓. Cuando todo sale bien, la última línea es: "Siguiente paso: reinicia el servidor (Ctrl+C y pnpm dev:all). Las tablas nuevas se crean solas."
4. Reinicia el servidor: en la terminal donde se ejecuta la app, presiona `Ctrl+C` y ejecuta `pnpm dev:all` de nuevo. Las tablas nuevas de la base de datos se crean solas en ese arranque.

## Instalar, opción manual (sin el comando)

El zip tiene la misma estructura de carpetas que el proyecto: cada archivo ya está en su ruta final. Basta con descomprimirlo encima de la carpeta del proyecto, combinando las carpetas.

1. Mac o Linux, en la carpeta del proyecto:

```bash
unzip -o ~/Downloads/clonador-modulo-criacao-1.3.1.zip -d .
```

   Windows (PowerShell), en la carpeta del proyecto:

```powershell
Expand-Archive -Force $HOME\Downloads\clonador-modulo-criacao-1.3.1.zip .
```

2. Reinicia el servidor (`Ctrl+C` y `pnpm dev:all`).
3. Ejecuta la verificación:

```bash
pnpm modulo verificar criacao
```

No se edita ningún archivo del núcleo de Clonador. El módulo solo agrega archivos nuevos y se integra solo: el servidor descubre la carpeta del módulo al arrancar, y la pantalla descubre su `index.tsx` al cargar.

## Cómo confirmar que funcionó

- En la terminal, `pnpm modulo verificar criacao` termina con "Todo en orden.".
- Con el servidor encendido, `pnpm modulo verificar criacao --servidor http://127.0.0.1:3310` confirma que el servidor ya cargó el módulo.
- En el navegador, el menú lateral pasa a mostrar: **Creatividades**, **Marcas y materiales**.
- Llena estos espacios de la pantalla: `pesquisa:clonar`, `pesquisa:novo-pedido-marca`. Donde antes había un aviso de "módulo no instalado", ahora aparece la función.

## Qué cambia en la base de datos

El servidor aplica por su cuenta, en orden, estas migraciones (cada una solo una vez): `0001_criacao.sql`. Solo crean tablas nuevas del módulo. Los datos que ya tienes no se borran.

## Dónde va cada archivo

Cada archivo viene en su ruta de destino: el zip y la carpeta del proyecto tienen la misma estructura. A continuación, para qué sirve cada carpeta.

**`apps/server/src/modulos/criacao/`**: Servidor: el punto de entrada del módulo y lo que hace sin pantalla.

- `apps/server/src/modulos/criacao/index.ts`
- `apps/server/src/modulos/criacao/integracao.test.ts`
- `apps/server/src/modulos/criacao/schema.ts`
- `apps/server/src/modulos/criacao/zip.ts`

**`apps/server/src/modulos/criacao/geracao/`**: Servidor: apoyo interno del módulo.

- `apps/server/src/modulos/criacao/geracao/geracao.test.ts`
- `apps/server/src/modulos/criacao/geracao/gerador-izi.test.ts`
- `apps/server/src/modulos/criacao/geracao/gerador-izi.ts`
- `apps/server/src/modulos/criacao/geracao/gerador-openrouter.ts`
- `apps/server/src/modulos/criacao/geracao/geradores.ts`
- `apps/server/src/modulos/criacao/geracao/idioma.test.ts`
- `apps/server/src/modulos/criacao/geracao/niveis.ts`
- `apps/server/src/modulos/criacao/geracao/plano.ts`
- `apps/server/src/modulos/criacao/geracao/prompt.ts`
- `apps/server/src/modulos/criacao/geracao/referencia.ts`

**`apps/server/src/modulos/criacao/i18n/`**: Idiomas: los textos del módulo en portugués, inglés y español.

- `apps/server/src/modulos/criacao/i18n/en.ts`
- `apps/server/src/modulos/criacao/i18n/es.ts`
- `apps/server/src/modulos/criacao/i18n/index.ts`
- `apps/server/src/modulos/criacao/i18n/pt.ts`

**`apps/server/src/modulos/criacao/jobs/`**: Servidor: tareas que se ejecutan en segundo plano, en la cola.

- `apps/server/src/modulos/criacao/jobs/gerar-imagem.ts`

**`apps/server/src/modulos/criacao/migracoes/`**: Base de datos: crea las tablas del módulo. Se ejecuta automáticamente cuando el servidor arranca.

- `apps/server/src/modulos/criacao/migracoes/0001_criacao.sql`

**`apps/server/src/modulos/criacao/routes/`**: Servidor: las direcciones de la API, es decir, lo que la pantalla le pide al servidor.

- `apps/server/src/modulos/criacao/routes/clones.ts`
- `apps/server/src/modulos/criacao/routes/marcas.ts`

**`apps/web/src/modulos/criacao/`**: Pantalla: el punto de entrada del módulo (rutas, menú y espacios).

- `apps/web/src/modulos/criacao/index.tsx`

**`apps/web/src/modulos/criacao/components/`**: Pantalla: piezas de página usadas por las pantallas del módulo.

- `apps/web/src/modulos/criacao/components/botao-clonar.tsx`
- `apps/web/src/modulos/criacao/components/campo-cor.tsx`
- `apps/web/src/modulos/criacao/components/criativo-card.tsx`
- `apps/web/src/modulos/criacao/components/marca-card.tsx`
- `apps/web/src/modulos/criacao/components/marca-form.tsx`
- `apps/web/src/modulos/criacao/components/marca-painel.tsx`
- `apps/web/src/modulos/criacao/components/marca-vitrine.tsx`
- `apps/web/src/modulos/criacao/components/materiais-marca.tsx`
- `apps/web/src/modulos/criacao/components/novo-criativo-dialog.tsx`
- `apps/web/src/modulos/criacao/components/novo-criativo-fonte.tsx`
- `apps/web/src/modulos/criacao/components/novo-criativo-pecas.tsx`
- `apps/web/src/modulos/criacao/components/seletor-de-marca.tsx`

**`apps/web/src/modulos/criacao/i18n/`**: Idiomas: los textos del módulo en portugués, inglés y español.

- `apps/web/src/modulos/criacao/i18n/en.ts`
- `apps/web/src/modulos/criacao/i18n/es.ts`
- `apps/web/src/modulos/criacao/i18n/pt.ts`

**`apps/web/src/modulos/criacao/lib/`**: Pantalla: pedidos al servidor, tipos y cálculos del módulo.

- `apps/web/src/modulos/criacao/lib/api.ts`
- `apps/web/src/modulos/criacao/lib/queries.ts`
- `apps/web/src/modulos/criacao/lib/types.ts`

**`apps/web/src/modulos/criacao/pages/`**: Pantalla: las páginas completas del módulo.

- `apps/web/src/modulos/criacao/pages/criativos.tsx`
- `apps/web/src/modulos/criacao/pages/marcas.tsx`

**`apps/web/src/modulos/criacao/pages/clonar/`**: Pantalla: las páginas completas del módulo.

- `apps/web/src/modulos/criacao/pages/clonar/index.tsx`
- `apps/web/src/modulos/criacao/pages/clonar/passo-custo.tsx`
- `apps/web/src/modulos/criacao/pages/clonar/passo-marca.tsx`
- `apps/web/src/modulos/criacao/pages/clonar/passo-referencia.tsx`
- `apps/web/src/modulos/criacao/pages/clonar/passo-resultado.tsx`
- `apps/web/src/modulos/criacao/pages/clonar/passo-textos.tsx`

**`docs/modulos/criacao/`**: Esta documentación, en portugués, inglés y español.

- `docs/modulos/criacao/INSTALAR.es.md`
- `docs/modulos/criacao/INSTALAR.md`
- `docs/modulos/criacao/INSTALL.md`

**`modulos/`**: La tarjeta de identidad del módulo: nombre, versión y de qué módulos depende.

- `modulos/criacao.json`

**`modulos/arquivos/`**: La lista de archivos del módulo, con la huella digital de cada uno. El comando de verificación usa esta lista.

- `modulos/arquivos/criacao.json`

Total: 54 archivos.

## Si algo sale mal

| Lo que aparece | Qué hacer |
|---|---|
| `El módulo "criacao" necesita el módulo ...` | Instala el módulo que pide el mensaje y ejecuta de nuevo. |
| `Estos archivos ya existen y son distintos del zip` | Alguien editó archivos del módulo. Ejecuta de nuevo con `--sobrescrever`: el instalador guarda una copia de tus archivos en `.clonador-backup`. |
| `pnpm modulo verificar criacao` muestra ✗ en "archivo(s) que faltan" | Ejecuta el instalador de nuevo con el mismo zip. Solo vuelve a poner lo que falta. |
| El menú no muestra el módulo | Reinicia el servidor y recarga la página (Cmd+Shift+R). |

## Quitar

```bash
pnpm modulo remover criacao
```

El comando borra solo los archivos que siguen como se instalaron. Los datos del módulo siguen en la base de datos, así que instalar de nuevo trae todo de vuelta.
