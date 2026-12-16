import MindElixir, { type MindElixirData, type NodeObj } from "mind-elixir";
import "mind-elixir/style";
import { es } from "mind-elixir/i18n";

interface NotaGuardada {
  id: number | string;
  titulo: string;
  contenido: string;
  fuente?: string;
  tamano?: string;
  color?: string;
}

const CLAVE_DB = "mis_notas_app";

function generarIdNodo(): string {
  return `nota_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function obtenerNombreArchivoBase(mind: MindElixir): string {
  const tituloRaiz = mind.getData()?.nodeData?.topic?.trim() || "mapa-mental";
  return (
    tituloRaiz
      .toLowerCase()
      .replace(/[^a-z0-9-_áéíóúñ ]/gi, "")
      .trim()
      .replace(/\s+/g, "-") || "mapa-mental"
  );
}

function cargarNotasDesdeDB(): NotaGuardada[] {
  const raw = localStorage.getItem(CLAVE_DB);
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error("Error al leer notas de localStorage:", error);
    return [];
  }
}

function obtenerElementoPadre(mind: MindElixir): HTMLElement | null {
  if (mind.currentNode instanceof HTMLElement) {
    return mind.currentNode;
  }

  const rootId = mind.getData()?.nodeData?.id;
  const canvas = document.getElementById("canvas");
  if (!canvas) return null;

  if (rootId) {
    const rootEl = canvas.querySelector(`[data-nodeid="${rootId}"]`) as HTMLElement | null;
    if (rootEl) return rootEl;
  }

  return (
    (canvas.querySelector("me-tpc") as HTMLElement | null) ||
    (canvas.querySelector("[data-nodeid]") as HTMLElement | null)
  );
}

function agregarNotaAlMapa(mind: MindElixir, nota: NotaGuardada) {
  const elementoPadre = obtenerElementoPadre(mind);
  if (!elementoPadre) {
    console.warn("No se encontró el elemento DOM del nodo padre en el mapa.");
    return;
  }

  const tituloLimpio = nota.titulo?.trim() || "Nota sin título";
  const resumen = nota.contenido?.trim()
    ? nota.contenido.trim().replace(/\s+/g, " ").slice(0, 60)
    : "";

  const textoNodo = resumen ? `${tituloLimpio}: ${resumen}...` : tituloLimpio;

  const nuevoNodoData: NodeObj = {
    id: generarIdNodo(),
    topic: textoNodo,
    children: [],
    style: nota.color ? { color: nota.color } : undefined,
  };

  try {
    mind.addChild(elementoPadre, nuevoNodoData);
  } catch (error) {
    console.error("Error al agregar el nodo en MindElixir:", error);
  }
}

function descargarArchivoDesdeUrl(href: string, nombreArchivo: string, revocarUrl = false) {
  const enlace = document.createElement("a");
  enlace.href = href;
  enlace.download = nombreArchivo;
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);

  if (revocarUrl) {
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
}

function descargarMapaJson(mind: MindElixir) {
  const datosMapa = mind.getData();
  const nombreBase = obtenerNombreArchivoBase(mind);
  const contenidoJson = JSON.stringify(datosMapa, null, 2);
  const blob = new Blob([contenidoJson], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  descargarArchivoDesdeUrl(url, `${nombreBase}.json`, true);
}

function esDatosMapaValidos(data: unknown): data is MindElixirData {
  if (!data || typeof data !== "object") return false;
  const candidate = data as { nodeData?: unknown };
  return Boolean(candidate.nodeData && typeof candidate.nodeData === "object");
}

function importarMapaJson(mind: MindElixir, file: File) {
  const reader = new FileReader();

  reader.onload = () => {
    try {
      const texto = String(reader.result || "");
      const parsed = JSON.parse(texto);

      if (!esDatosMapaValidos(parsed)) {
        alert("El archivo JSON no tiene una estructura válida de mapa mental.");
        return;
      }

      mind.refresh(parsed);
    } catch (error) {
      console.error("Error al importar el JSON del mapa:", error);
      alert("No se pudo leer el archivo JSON. Verifica que esté bien formado.");
    }
  };

  reader.onerror = () => {
    console.error("Error al leer el archivo seleccionado:", reader.error);
    alert("Ocurrió un error al abrir el archivo.");
  };

  reader.readAsText(file, "utf-8");
}

async function exportarMapaPng(mind: MindElixir) {
  const nombreBase = obtenerNombreArchivoBase(mind);
  const contenedorCanvas = document.getElementById("canvas");

  if (!contenedorCanvas) {
    alert("No se encontró el contenedor #canvas.");
    return;
  }

  try {
    const instanciaConExport = mind as unknown as {
      exportPng?: () => Promise<Blob | string> | Blob | string;
    };
    if (typeof instanciaConExport.exportPng === "function") {
      const res = await instanciaConExport.exportPng();
      if (res instanceof Blob) {
        const url = URL.createObjectURL(res);
        descargarArchivoDesdeUrl(url, `${nombreBase}.png`, true);
        return;
      }
      if (typeof res === "string" && res.length > 0) {
        descargarArchivoDesdeUrl(res, `${nombreBase}.png`, false);
        return;
      }
    }

    const svgEl = contenedorCanvas.querySelector("svg");
    if (!svgEl) {
      alert("No se encontró el gráfico del mapa para exportar.");
      return;
    }

    const rect = svgEl.getBoundingClientRect();
    const ancho = Math.max(Math.round(rect.width), 800);
    const alto = Math.max(Math.round(rect.height), 600);

    const clonSvg = svgEl.cloneNode(true) as SVGSVGElement;
    clonSvg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clonSvg.setAttribute("width", String(ancho));
    clonSvg.setAttribute("height", String(alto));

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(clonSvg);
    const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
    const svgUrl = URL.createObjectURL(svgBlob);

    const imagen = new Image();
    imagen.onload = () => {
      const canvas2d = document.createElement("canvas");
      canvas2d.width = ancho;
      canvas2d.height = alto;

      const ctx = canvas2d.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(svgUrl);
        alert("No se pudo inicializar el lienzo 2D para exportar.");
        return;
      }

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, ancho, alto);
      ctx.drawImage(imagen, 0, 0, ancho, alto);
      URL.revokeObjectURL(svgUrl);

      canvas2d.toBlob((blobPng) => {
        if (!blobPng) {
          alert("No se pudo generar el archivo PNG.");
          return;
        }
        const pngUrl = URL.createObjectURL(blobPng);
        descargarArchivoDesdeUrl(pngUrl, `${nombreBase}.png`, true);
      }, "image/png");
    };

    imagen.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      alert("No se pudo renderizar el mapa como imagen PNG.");
    };

    imagen.src = svgUrl;
  } catch (error) {
    console.error("Error al exportar mapa en PNG:", error);
    alert("Ocurrió un error al exportar el mapa en PNG.");
  }
}

function crearModalNotas(mind: MindElixir, onClose: () => void) {
  const overlay = document.createElement("div");
  overlay.className = "nota-modal-backdrop";
  overlay.innerHTML = `
    <div class="nota-modal" role="dialog" aria-modal="true" aria-labelledby="nota-modal-title">
      <div class="nota-modal-header">
        <h2 id="nota-modal-title">Seleccionar nota</h2>
        <button type="button" class="nota-modal-close" aria-label="Cerrar modal">✕</button>
      </div>
      <input
        type="search"
        class="nota-modal-search"
        placeholder="Buscar por título o contenido..."
        autocomplete="off"
      />
      <div class="nota-modal-list"></div>
    </div>
  `;

  const cerrar = () => {
    overlay.remove();
    onClose();
  };

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) cerrar();
  });

  overlay.querySelector(".nota-modal-close")?.addEventListener("click", cerrar);

  const inputBuscar = overlay.querySelector(".nota-modal-search") as HTMLInputElement;
  const listaContenedor = overlay.querySelector(".nota-modal-list") as HTMLDivElement;
  const todasLasNotas = cargarNotasDesdeDB();

  const pintarLista = (filtro = "") => {
    const q = filtro.toLowerCase().trim();
    const filtradas = todasLasNotas.filter(
      (n) =>
        (n.titulo || "").toLowerCase().includes(q) ||
        (n.contenido || "").toLowerCase().includes(q)
    );

    listaContenedor.innerHTML = "";

    if (filtradas.length === 0) {
      listaContenedor.innerHTML = `<p class="nota-modal-empty">No se encontraron notas guardadas en "${CLAVE_DB}".</p>`;
      return;
    }

    filtradas.forEach((nota) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "nota-modal-item";

      const titulo = document.createElement("div");
      titulo.className = "nota-modal-item-title";
      titulo.textContent = nota.titulo?.trim() || "Sin título";

      const preview = document.createElement("div");
      preview.className = "nota-modal-item-preview";
      preview.textContent = nota.contenido?.trim() || "Sin contenido...";

      item.append(titulo, preview);
      item.addEventListener("click", () => {
        agregarNotaAlMapa(mind, nota);
        cerrar();
      });

      listaContenedor.appendChild(item);
    });
  };

  inputBuscar.addEventListener("input", () => pintarLista(inputBuscar.value));
  pintarLista();

  document.body.appendChild(overlay);
  inputBuscar.focus();
}

function configurarBarraLateral(mind: MindElixir) {
  const barra = document.querySelector(".bar");
  if (!barra) return;

  barra.innerHTML = `
    <span class="bar-label">Herramientas</span>
    <button type="button" id="btn-agregar-nota" class="btn-2027">
      <span>+</span> Agregar nota
    </button>
    <button type="button" id="btn-descargar-mapa" class="btn-2027">
      <span>↓</span> Descargar JSON
    </button>
    <button type="button" id="btn-importar-mapa" class="btn-2027">
      <span>↑</span> Importar JSON
    </button>
    <button type="button" id="btn-exportar-png" class="btn-2027">
      <span>🖼</span> Exportar PNG
    </button>
    <input type="file" id="input-importar-json" accept=".json,application/json" hidden />
    <p class="bar-hint">Selecciona un nodo en el mapa o se añadirá al tema principal.</p>
  `;

  const btnAgregar = document.getElementById("btn-agregar-nota");
  btnAgregar?.addEventListener("click", () => {
    crearModalNotas(mind, () => {
      btnAgregar.focus();
    });
  });

  const btnDescargar = document.getElementById("btn-descargar-mapa");
  btnDescargar?.addEventListener("click", () => {
    descargarMapaJson(mind);
  });

  const inputImportar = document.getElementById("input-importar-json") as HTMLInputElement | null;
  const btnImportar = document.getElementById("btn-importar-mapa");
  btnImportar?.addEventListener("click", () => {
    inputImportar?.click();
  });

  inputImportar?.addEventListener("change", () => {
    const archivo = inputImportar.files?.[0];
    if (archivo) {
      importarMapaJson(mind, archivo);
    }
    inputImportar.value = "";
  });

  const btnExportarPng = document.getElementById("btn-exportar-png");
  btnExportarPng?.addEventListener("click", () => {
    void exportarMapaPng(mind);
  });
}

function dibujar() {
  const canvas = document.getElementById("canvas");
  if (!canvas) return;

  const mind = new MindElixir({
    el: "#canvas",
    direction: MindElixir.SIDE,
    contextMenu: {
      locale: es,
    },
    toolBar: true,
    nodeMenu: true,
    keypress: true,
  });

  const data = MindElixir.new("Tema principal");
  mind.init(data);
  configurarBarraLateral(mind);
}

dibujar();