# Instalar el módulo Funil (versión 1.4.0)

> Esta guía también existe en otros idiomas: [Português](INSTALAR.md) y [English](INSTALL.md).

Elige una persona o una empresa (su página en la Biblioteca de Anuncios) y mira, con el costo a la vista, su embudo completo: a dónde lleva cada anuncio, qué dice cada página de venta, qué muestra Google y un resumen de quién es el lead, los argumentos y el camino. También mapea a los competidores de una palabra, por los anuncios de Meta de quien mantiene más creativos por más tiempo, o por la búsqueda en Google.

## Antes de empezar

- El Clonador base ya está instalado y se abre en el navegador en http://localhost:5310.
- Este módulo necesita: **Pesquisa**. Para ver qué ya está instalado, ejecuta `pnpm modulo listar`.
- El módulo **Pesquisa** debe estar en la versión **1.16.0** o más nueva. Si el tuyo es más antiguo, instala primero su zip nuevo.
- Este módulo necesita el núcleo **1.8.0** o más nuevo (la versión que está en `package.json`).
- Claves que usa: Apify, OpenRouter, Jev (opcional). Pegas cada una en Configuración, dentro de la app.
- El archivo que recibiste se llama `clonador-modulo-funil-1.4.0.zip`. Guárdalo fuera de la carpeta del proyecto.
- El comando `pnpm modulo` habla el idioma de tu terminal (portugués, inglés o español). Para cambiarlo, usa `--idioma pt`, `--idioma en` o `--idioma es` (por ejemplo, `pnpm modulo listar --idioma en`), o define la variable `CLONADOR_IDIOMA`.

## Instalar, opción automática (recomendada)

1. Abre la terminal en la carpeta del proyecto (la carpeta que tiene el `package.json`).
2. Ejecuta esto (cambia la ruta por el lugar donde guardaste el zip):

```bash
pnpm modulo instalar ~/Downloads/clonador-modulo-funil-1.4.0.zip
```

3. El comando revisa el zip, copia los archivos a los lugares correctos y termina con la lista de verificación. Todas las líneas deben empezar con ✓. Cuando todo sale bien, la última línea es: "Siguiente paso: reinicia el servidor (Ctrl+C y pnpm dev:all). Las tablas nuevas se crean solas."
4. Reinicia el servidor: en la terminal donde se ejecuta la app, presiona `Ctrl+C` y ejecuta `pnpm dev:all` de nuevo. Las tablas nuevas de la base de datos se crean solas en ese arranque.

## Instalar, opción manual (sin el comando)

El zip tiene la misma estructura de carpetas que el proyecto: cada archivo ya está en su ruta final. Basta con descomprimirlo encima de la carpeta del proyecto, combinando las carpetas.

1. Mac o Linux, en la carpeta del proyecto:

```bash
unzip -o ~/Downloads/clonador-modulo-funil-1.4.0.zip -d .
```

   Windows (PowerShell), en la carpeta del proyecto:

```powershell
Expand-Archive -Force $HOME\Downloads\clonador-modulo-funil-1.4.0.zip .
```

2. Reinicia el servidor (`Ctrl+C` y `pnpm dev:all`).
3. Ejecuta la verificación:

```bash
pnpm modulo verificar funil
```

No se edita ningún archivo del núcleo de Clonador. El módulo solo agrega archivos nuevos y se integra solo: el servidor descubre la carpeta del módulo al arrancar, y la pantalla descubre su `index.tsx` al cargar.

## Cómo confirmar que funcionó

- En la terminal, `pnpm modulo verificar funil` termina con "Todo en orden.".
- Con el servidor encendido, `pnpm modulo verificar funil --servidor http://127.0.0.1:3310` confirma que el servidor ya cargó el módulo.
- En el navegador, el menú lateral pasa a mostrar: **Embudo**, **Nuevo embudo**.

## Qué cambia en la base de datos

El servidor aplica por su cuenta, en orden, estas migraciones (cada una solo una vez): `0001_funil.sql`, `0002_funil_anuncios.sql`. Solo crean tablas nuevas del módulo. Los datos que ya tienes no se borran.

## Dónde va cada archivo

Cada archivo viene en su ruta de destino: el zip y la carpeta del proyecto tienen la misma estructura. A continuación, para qué sirve cada carpeta.

**`apps/server/src/modulos/funil/`**: Servidor: el punto de entrada del módulo y lo que hace sin pantalla.

- `apps/server/src/modulos/funil/acoes.ts`
- `apps/server/src/modulos/funil/destino.test.ts`
- `apps/server/src/modulos/funil/destino.ts`
- `apps/server/src/modulos/funil/escolha.test.ts`
- `apps/server/src/modulos/funil/escolha.ts`
- `apps/server/src/modulos/funil/estimativa.test.ts`
- `apps/server/src/modulos/funil/estimativa.ts`
- `apps/server/src/modulos/funil/estudo.ts`
- `apps/server/src/modulos/funil/fila.ts`
- `apps/server/src/modulos/funil/index.ts`
- `apps/server/src/modulos/funil/mapa.test.ts`
- `apps/server/src/modulos/funil/mapa.ts`
- `apps/server/src/modulos/funil/maquina-anuncios.integracao.test.ts`
- `apps/server/src/modulos/funil/maquina-pessoa.integracao.test.ts`
- `apps/server/src/modulos/funil/maquina.integracao.test.ts`
- `apps/server/src/modulos/funil/modelo-funil.test.ts`
- `apps/server/src/modulos/funil/modelo-funil.ts`
- `apps/server/src/modulos/funil/ranking.test.ts`
- `apps/server/src/modulos/funil/ranking.ts`
- `apps/server/src/modulos/funil/rotas.integracao.test.ts`
- `apps/server/src/modulos/funil/schema.ts`
- `apps/server/src/modulos/funil/sem-anuncios.ts`
- `apps/server/src/modulos/funil/termo.ts`
- `apps/server/src/modulos/funil/transparencia.test.ts`
- `apps/server/src/modulos/funil/transparencia.ts`

**`apps/server/src/modulos/funil/i18n/`**: Idiomas: los textos del módulo en portugués, inglés y español.

- `apps/server/src/modulos/funil/i18n/en.ts`
- `apps/server/src/modulos/funil/i18n/es.ts`
- `apps/server/src/modulos/funil/i18n/index.ts`
- `apps/server/src/modulos/funil/i18n/pt.ts`

**`apps/server/src/modulos/funil/jobs/`**: Servidor: tareas que se ejecutan en segundo plano, en la cola.

- `apps/server/src/modulos/funil/jobs/avancar.ts`
- `apps/server/src/modulos/funil/jobs/transparencia.ts`

**`apps/server/src/modulos/funil/migracoes/`**: Base de datos: crea las tablas del módulo. Se ejecuta automáticamente cuando el servidor arranca.

- `apps/server/src/modulos/funil/migracoes/0001_funil.sql`
- `apps/server/src/modulos/funil/migracoes/0002_funil_anuncios.sql`

**`apps/server/src/modulos/funil/providers/`**: Servidor: habla con servicios externos (OpenRouter, Apify y similares).

- `apps/server/src/modulos/funil/providers/apify-transparencia.ts`

**`apps/server/src/modulos/funil/routes/`**: Servidor: las direcciones de la API, es decir, lo que la pantalla le pide al servidor.

- `apps/server/src/modulos/funil/routes/funis.ts`

**`apps/web/src/modulos/funil/`**: Pantalla: el punto de entrada del módulo (rutas, menú y espacios).

- `apps/web/src/modulos/funil/index.tsx`

**`apps/web/src/modulos/funil/components/`**: Pantalla: piezas de página usadas por las pantallas del módulo.

- `apps/web/src/modulos/funil/components/funil-amostra.tsx`
- `apps/web/src/modulos/funil/components/funil-andamento.tsx`
- `apps/web/src/modulos/funil/components/funil-anunciante.tsx`
- `apps/web/src/modulos/funil/components/funil-card.tsx`
- `apps/web/src/modulos/funil/components/funil-concorrente.tsx`
- `apps/web/src/modulos/funil/components/funil-copiar.tsx`
- `apps/web/src/modulos/funil/components/funil-degraus.tsx`
- `apps/web/src/modulos/funil/components/funil-desenho.tsx`
- `apps/web/src/modulos/funil/components/funil-escolha.tsx`
- `apps/web/src/modulos/funil/components/funil-estudar.tsx`
- `apps/web/src/modulos/funil/components/funil-gasto.tsx`
- `apps/web/src/modulos/funil/components/funil-google.tsx`
- `apps/web/src/modulos/funil/components/funil-oferta-card.tsx`
- `apps/web/src/modulos/funil/components/funil-oferta-ficha.tsx`
- `apps/web/src/modulos/funil/components/funil-resumo.tsx`
- `apps/web/src/modulos/funil/components/funil-selo.tsx`
- `apps/web/src/modulos/funil/components/funil-sintese.tsx`
- `apps/web/src/modulos/funil/components/novo-funil-custo.tsx`
- `apps/web/src/modulos/funil/components/novo-funil-form.tsx`
- `apps/web/src/modulos/funil/components/novo-funil-pessoa.tsx`

**`apps/web/src/modulos/funil/i18n/`**: Idiomas: los textos del módulo en portugués, inglés y español.

- `apps/web/src/modulos/funil/i18n/en.ts`
- `apps/web/src/modulos/funil/i18n/es.ts`
- `apps/web/src/modulos/funil/i18n/pt.ts`

**`apps/web/src/modulos/funil/lib/`**: Pantalla: pedidos al servidor, tipos y cálculos del módulo.

- `apps/web/src/modulos/funil/lib/amostra.test.ts`
- `apps/web/src/modulos/funil/lib/andamento.test.ts`
- `apps/web/src/modulos/funil/lib/andamento.ts`
- `apps/web/src/modulos/funil/lib/anunciante.test.ts`
- `apps/web/src/modulos/funil/lib/anunciante.ts`
- `apps/web/src/modulos/funil/lib/api.ts`
- `apps/web/src/modulos/funil/lib/atraso.ts`
- `apps/web/src/modulos/funil/lib/biblioteca-url.test.ts`
- `apps/web/src/modulos/funil/lib/caminho.test.ts`
- `apps/web/src/modulos/funil/lib/caminho.ts`
- `apps/web/src/modulos/funil/lib/degraus.test.ts`
- `apps/web/src/modulos/funil/lib/degraus.ts`
- `apps/web/src/modulos/funil/lib/escolha.test.ts`
- `apps/web/src/modulos/funil/lib/escolha.ts`
- `apps/web/src/modulos/funil/lib/estimativa.test.ts`
- `apps/web/src/modulos/funil/lib/estimativa.ts`
- `apps/web/src/modulos/funil/lib/mapa-texto.test.ts`
- `apps/web/src/modulos/funil/lib/mapa-texto.ts`
- `apps/web/src/modulos/funil/lib/novo.test.ts`
- `apps/web/src/modulos/funil/lib/novo.ts`
- `apps/web/src/modulos/funil/lib/oferta.test.ts`
- `apps/web/src/modulos/funil/lib/oferta.ts`
- `apps/web/src/modulos/funil/lib/pessoa.test.ts`
- `apps/web/src/modulos/funil/lib/pessoa.ts`
- `apps/web/src/modulos/funil/lib/queries.ts`
- `apps/web/src/modulos/funil/lib/sintese.test.ts`
- `apps/web/src/modulos/funil/lib/sintese.ts`
- `apps/web/src/modulos/funil/lib/textos-sem-valor.test.ts`
- `apps/web/src/modulos/funil/lib/types.ts`

**`apps/web/src/modulos/funil/pages/`**: Pantalla: las páginas completas del módulo.

- `apps/web/src/modulos/funil/pages/funil.tsx`
- `apps/web/src/modulos/funil/pages/funis.tsx`
- `apps/web/src/modulos/funil/pages/novo.tsx`

**`docs/modulos/funil/`**: Esta documentación, en portugués, inglés y español.

- `docs/modulos/funil/INSTALAR.es.md`
- `docs/modulos/funil/INSTALAR.md`
- `docs/modulos/funil/INSTALL.md`
- `docs/modulos/funil/README.md`

**`modulos/`**: La tarjeta de identidad del módulo: nombre, versión y de qué módulos depende.

- `modulos/funil.json`

**`modulos/arquivos/`**: La lista de archivos del módulo, con la huella digital de cada uno. El comando de verificación usa esta lista.

- `modulos/arquivos/funil.json`

Total: 97 archivos.

## Si algo sale mal

| Lo que aparece | Qué hacer |
|---|---|
| `El módulo "funil" necesita el módulo ...` | Instala el módulo que pide el mensaje y ejecuta de nuevo. |
| `Estos archivos ya existen y son distintos del zip` | Alguien editó archivos del módulo. Ejecuta de nuevo con `--sobrescrever`: el instalador guarda una copia de tus archivos en `.clonador-backup`. |
| `pnpm modulo verificar funil` muestra ✗ en "archivo(s) que faltan" | Ejecuta el instalador de nuevo con el mismo zip. Solo vuelve a poner lo que falta. |
| El menú no muestra el módulo | Reinicia el servidor y recarga la página (Cmd+Shift+R). |

## Quitar

```bash
pnpm modulo remover funil
```

El comando borra solo los archivos que siguen como se instalaron. Los datos del módulo siguen en la base de datos, así que instalar de nuevo trae todo de vuelta.
