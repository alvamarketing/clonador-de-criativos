# Instalar el módulo Meu gosto (versión 1.3.1)

> Esta guía también existe en otros idiomas: [Português](INSTALAR.md) y [English](INSTALL.md).

Sube el archivo de actividad que genera el propio Instagram (el zip en JSON) y mira el retrato de lo que consumes: formatos, temas, aperturas, hashtags y las cuentas que más pesan, separando a quien conoces de quien quieres estudiar. Envía las cuentas de interés a Redes sociales y Personas y negocios con un clic, sin recopilar nada. Leer seguidores y clasificar el contenido son opcionales, muestran el costo antes y solo se ejecutan al hacer clic.

## Antes de empezar

- El Clonador base ya está instalado y se abre en el navegador en http://localhost:5310.
- Este módulo necesita: **Pesquisa**. Para ver qué ya está instalado, ejecuta `pnpm modulo listar`.
- El módulo **Pesquisa** debe estar en la versión **1.15.1** o más nueva. Si el tuyo es más antiguo, instala primero su zip nuevo.
- Este módulo necesita el núcleo **1.9.0** o más nuevo (la versión que está en `package.json`).
- Claves que usa: Apify (opcional), Jev (opcional). Pegas cada una en Configuración, dentro de la app.
- El archivo que recibiste se llama `clonador-modulo-gosto-1.3.1.zip`. Guárdalo fuera de la carpeta del proyecto.
- El comando `pnpm modulo` habla el idioma de tu terminal (portugués, inglés o español). Para cambiarlo, usa `--idioma pt`, `--idioma en` o `--idioma es` (por ejemplo, `pnpm modulo listar --idioma en`), o define la variable `CLONADOR_IDIOMA`.

## Instalar, opción automática (recomendada)

1. Abre la terminal en la carpeta del proyecto (la carpeta que tiene el `package.json`).
2. Ejecuta esto (cambia la ruta por el lugar donde guardaste el zip):

```bash
pnpm modulo instalar ~/Downloads/clonador-modulo-gosto-1.3.1.zip
```

3. El comando revisa el zip, copia los archivos a los lugares correctos y termina con la lista de verificación. Todas las líneas deben empezar con ✓. Cuando todo sale bien, la última línea es: "Siguiente paso: reinicia el servidor (Ctrl+C y pnpm dev:all). Las tablas nuevas se crean solas."
4. Reinicia el servidor: en la terminal donde se ejecuta la app, presiona `Ctrl+C` y ejecuta `pnpm dev:all` de nuevo. Las tablas nuevas de la base de datos se crean solas en ese arranque.

## Instalar, opción manual (sin el comando)

El zip tiene la misma estructura de carpetas que el proyecto: cada archivo ya está en su ruta final. Basta con descomprimirlo encima de la carpeta del proyecto, combinando las carpetas.

1. Mac o Linux, en la carpeta del proyecto:

```bash
unzip -o ~/Downloads/clonador-modulo-gosto-1.3.1.zip -d .
```

   Windows (PowerShell), en la carpeta del proyecto:

```powershell
Expand-Archive -Force $HOME\Downloads\clonador-modulo-gosto-1.3.1.zip .
```

2. Reinicia el servidor (`Ctrl+C` y `pnpm dev:all`).
3. Ejecuta la verificación:

```bash
pnpm modulo verificar gosto
```

No se edita ningún archivo del núcleo de Clonador. El módulo solo agrega archivos nuevos y se integra solo: el servidor descubre la carpeta del módulo al arrancar, y la pantalla descubre su `index.tsx` al cargar.

## Cómo confirmar que funcionó

- En la terminal, `pnpm modulo verificar gosto` termina con "Todo en orden.".
- Con el servidor encendido, `pnpm modulo verificar gosto --servidor http://127.0.0.1:3310` confirma que el servidor ya cargó el módulo.
- En el navegador, el menú lateral pasa a mostrar: **Mi gusto**.

## Qué cambia en la base de datos

El servidor aplica por su cuenta, en orden, estas migraciones (cada una solo una vez): `0001_gosto.sql`. Solo crean tablas nuevas del módulo. Los datos que ya tienes no se borran.

## Dónde va cada archivo

Cada archivo viene en su ruta de destino: el zip y la carpeta del proyecto tienen la misma estructura. A continuación, para qué sirve cada carpeta.

**`apps/server/src/modulos/gosto/`**: Servidor: el punto de entrada del módulo y lo que hace sin pantalla.

- `apps/server/src/modulos/gosto/acoes.ts`
- `apps/server/src/modulos/gosto/acompanhar.integracao.test.ts`
- `apps/server/src/modulos/gosto/acompanhar.ts`
- `apps/server/src/modulos/gosto/analise.test.ts`
- `apps/server/src/modulos/gosto/analise.ts`
- `apps/server/src/modulos/gosto/ceder.ts`
- `apps/server/src/modulos/gosto/contas.test.ts`
- `apps/server/src/modulos/gosto/contas.ts`
- `apps/server/src/modulos/gosto/dados.ts`
- `apps/server/src/modulos/gosto/estimativa.test.ts`
- `apps/server/src/modulos/gosto/estimativa.ts`
- `apps/server/src/modulos/gosto/fixture.ts`
- `apps/server/src/modulos/gosto/importacao.ts`
- `apps/server/src/modulos/gosto/importar.test.ts`
- `apps/server/src/modulos/gosto/importar.ts`
- `apps/server/src/modulos/gosto/index.ts`
- `apps/server/src/modulos/gosto/itens-da-conta.integracao.test.ts`
- `apps/server/src/modulos/gosto/itens-da-conta.test.ts`
- `apps/server/src/modulos/gosto/itens-da-conta.ts`
- `apps/server/src/modulos/gosto/ligacao.test.ts`
- `apps/server/src/modulos/gosto/ligacao.ts`
- `apps/server/src/modulos/gosto/perguntas.test.ts`
- `apps/server/src/modulos/gosto/perguntas.ts`
- `apps/server/src/modulos/gosto/pontos.ts`
- `apps/server/src/modulos/gosto/rotas.integracao.test.ts`
- `apps/server/src/modulos/gosto/schema.ts`
- `apps/server/src/modulos/gosto/sugestao.test.ts`
- `apps/server/src/modulos/gosto/sugestao.ts`
- `apps/server/src/modulos/gosto/tarefas.integracao.test.ts`
- `apps/server/src/modulos/gosto/tipos.ts`
- `apps/server/src/modulos/gosto/zip.test.ts`
- `apps/server/src/modulos/gosto/zip.ts`

**`apps/server/src/modulos/gosto/i18n/`**: Idiomas: los textos del módulo en portugués, inglés y español.

- `apps/server/src/modulos/gosto/i18n/en.ts`
- `apps/server/src/modulos/gosto/i18n/es.ts`
- `apps/server/src/modulos/gosto/i18n/index.ts`
- `apps/server/src/modulos/gosto/i18n/pt.ts`

**`apps/server/src/modulos/gosto/jobs/`**: Servidor: tareas que se ejecutan en segundo plano, en la cola.

- `apps/server/src/modulos/gosto/jobs/classificar-item.ts`
- `apps/server/src/modulos/gosto/jobs/ler-seguidores.ts`

**`apps/server/src/modulos/gosto/migracoes/`**: Base de datos: crea las tablas del módulo. Se ejecuta automáticamente cuando el servidor arranca.

- `apps/server/src/modulos/gosto/migracoes/0001_gosto.sql`

**`apps/server/src/modulos/gosto/providers/`**: Servidor: habla con servicios externos (OpenRouter, Apify y similares).

- `apps/server/src/modulos/gosto/providers/apify-perfis.ts`

**`apps/server/src/modulos/gosto/routes/`**: Servidor: las direcciones de la API, es decir, lo que la pantalla le pide al servidor.

- `apps/server/src/modulos/gosto/routes/gosto.ts`

**`apps/web/src/modulos/gosto/`**: Pantalla: el punto de entrada del módulo (rutas, menú y espacios).

- `apps/web/src/modulos/gosto/index.tsx`

**`apps/web/src/modulos/gosto/components/`**: Pantalla: piezas de página usadas por las pantallas del módulo.

- `apps/web/src/modulos/gosto/components/gosto-acompanhar.tsx`
- `apps/web/src/modulos/gosto/components/gosto-analise.tsx`
- `apps/web/src/modulos/gosto/components/gosto-avatar.tsx`
- `apps/web/src/modulos/gosto/components/gosto-barras.tsx`
- `apps/web/src/modulos/gosto/components/gosto-bloco-pessoa.tsx`
- `apps/web/src/modulos/gosto/components/gosto-chips.tsx`
- `apps/web/src/modulos/gosto/components/gosto-conta-linha.tsx`
- `apps/web/src/modulos/gosto/components/gosto-contas.tsx`
- `apps/web/src/modulos/gosto/components/gosto-conteudos.tsx`
- `apps/web/src/modulos/gosto/components/gosto-copiar.tsx`
- `apps/web/src/modulos/gosto/components/gosto-faixa.tsx`
- `apps/web/src/modulos/gosto/components/gosto-importar.tsx`
- `apps/web/src/modulos/gosto/components/gosto-passo.tsx`

**`apps/web/src/modulos/gosto/i18n/`**: Idiomas: los textos del módulo en portugués, inglés y español.

- `apps/web/src/modulos/gosto/i18n/en.ts`
- `apps/web/src/modulos/gosto/i18n/es.ts`
- `apps/web/src/modulos/gosto/i18n/pt.ts`

**`apps/web/src/modulos/gosto/lib/`**: Pantalla: pedidos al servidor, tipos y cálculos del módulo.

- `apps/web/src/modulos/gosto/lib/acompanhar.test.ts`
- `apps/web/src/modulos/gosto/lib/acompanhar.ts`
- `apps/web/src/modulos/gosto/lib/api.ts`
- `apps/web/src/modulos/gosto/lib/arquivo.test.ts`
- `apps/web/src/modulos/gosto/lib/arquivo.ts`
- `apps/web/src/modulos/gosto/lib/barras.test.ts`
- `apps/web/src/modulos/gosto/lib/barras.ts`
- `apps/web/src/modulos/gosto/lib/cache.test.ts`
- `apps/web/src/modulos/gosto/lib/cache.ts`
- `apps/web/src/modulos/gosto/lib/chaves.test.ts`
- `apps/web/src/modulos/gosto/lib/chaves.ts`
- `apps/web/src/modulos/gosto/lib/contas.test.ts`
- `apps/web/src/modulos/gosto/lib/contas.ts`
- `apps/web/src/modulos/gosto/lib/custo.test.ts`
- `apps/web/src/modulos/gosto/lib/custo.ts`
- `apps/web/src/modulos/gosto/lib/dicionario.test.ts`
- `apps/web/src/modulos/gosto/lib/fila.test.ts`
- `apps/web/src/modulos/gosto/lib/fila.ts`
- `apps/web/src/modulos/gosto/lib/formato.test.ts`
- `apps/web/src/modulos/gosto/lib/formato.ts`
- `apps/web/src/modulos/gosto/lib/itens.test.ts`
- `apps/web/src/modulos/gosto/lib/itens.ts`
- `apps/web/src/modulos/gosto/lib/passos.test.ts`
- `apps/web/src/modulos/gosto/lib/passos.ts`
- `apps/web/src/modulos/gosto/lib/queries.ts`
- `apps/web/src/modulos/gosto/lib/resumo.test.ts`
- `apps/web/src/modulos/gosto/lib/resumo.ts`
- `apps/web/src/modulos/gosto/lib/rotulos.test.ts`
- `apps/web/src/modulos/gosto/lib/rotulos.ts`
- `apps/web/src/modulos/gosto/lib/types.ts`

**`apps/web/src/modulos/gosto/pages/`**: Pantalla: las páginas completas del módulo.

- `apps/web/src/modulos/gosto/pages/gosto.tsx`

**`docs/modulos/gosto/`**: Esta documentación, en portugués, inglés y español.

- `docs/modulos/gosto/INSTALAR.es.md`
- `docs/modulos/gosto/INSTALAR.md`
- `docs/modulos/gosto/INSTALL.md`
- `docs/modulos/gosto/README.md`

**`modulos/`**: La tarjeta de identidad del módulo: nombre, versión y de qué módulos depende.

- `modulos/gosto.json`

**`modulos/arquivos/`**: La lista de archivos del módulo, con la huella digital de cada uno. El comando de verificación usa esta lista.

- `modulos/arquivos/gosto.json`

Total: 95 archivos.

## Si algo sale mal

| Lo que aparece | Qué hacer |
|---|---|
| `El módulo "gosto" necesita el módulo ...` | Instala el módulo que pide el mensaje y ejecuta de nuevo. |
| `Estos archivos ya existen y son distintos del zip` | Alguien editó archivos del módulo. Ejecuta de nuevo con `--sobrescrever`: el instalador guarda una copia de tus archivos en `.clonador-backup`. |
| `pnpm modulo verificar gosto` muestra ✗ en "archivo(s) que faltan" | Ejecuta el instalador de nuevo con el mismo zip. Solo vuelve a poner lo que falta. |
| El menú no muestra el módulo | Reinicia el servidor y recarga la página (Cmd+Shift+R). |

## Quitar

```bash
pnpm modulo remover gosto
```

El comando borra solo los archivos que siguen como se instalaron. Los datos del módulo siguen en la base de datos, así que instalar de nuevo trae todo de vuelta.
