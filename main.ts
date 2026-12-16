import MindElixir, { type NodeObj } from "mind-elixir";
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

function obtenerNodoDestino(mind: MindElixir): NodeObj | null {
  const data = mind.getData();
  const root = data?.nodeData ?? null;

  const current = mind.currentNode as (HTMLElement & { nodeObj?: NodeObj }) | null;
  if (current?.nodeObj?.id) {
    return current.nodeObj;
  }

  return root;
}

function agregarNotaAlMapa(mind: MindElixir, nota: NotaGuardada) {
  const padre = obtenerNodoDestino(mind);
  if (!padre) {
    console.warn("No se encontró un nodo padre válido en el mapa.");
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
    mind.addChild(padre, nuevoNodoData);
    mind.refresh?.();
  } catch (error) {
    console.error("Error al agregar el nodo en MindElixir:", error);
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
    <span class="bar-label">Notas</span>
    <button type="button" id="btn-agregar-nota" class="btn-2027">
      <span>+</span> Agregar nota
    </button>
    <p class="bar-hint">Selecciona un nodo en el mapa o se añadirá al tema principal.</p>
  `;

  const btnAgregar = document.getElementById("btn-agregar-nota");
  btnAgregar?.addEventListener("click", () => {
    crearModalNotas(mind, () => {
      btnAgregar.focus();
    });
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