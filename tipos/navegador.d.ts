type ControlFormulario = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

interface AvisoDeInstalacion extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface ServiceWorkerRegistration {
  readonly periodicSync?: {
    register(tag: string, opciones?: { minInterval?: number }): Promise<void>;
    unregister(tag: string): Promise<void>;
  };
}

interface Navigator {
  readonly standalone?: boolean;
}

interface WindowEventMap {
  beforeinstallprompt: AvisoDeInstalacion;
  "nube-permisos": CustomEvent<{ antes?: { perfil?: string; admin?: boolean } }>;
  "nube-cambio": CustomEvent<{ cambios: Array<{ clave: string; por?: string }>; deOtros: Array<{ clave: string; por?: string }> }>;
  "mapa-guardado": CustomEvent<{ nombre: string }>;
  "datos-guardados": CustomEvent<string[]>;
  "mis-horas": CustomEvent;
  "horas-cambio": CustomEvent;
}

interface Window {
  __nPinta?: number;
  __instalar?: AvisoDeInstalacion | null;
  L?: typeof import("leaflet");
  PDFLib?: typeof import("pdf-lib");
  fontkit?: Parameters<import("pdf-lib").PDFDocument["registerFontkit"]>[0];
  BarcodeDetector?: new (opciones?: { formats: string[] }) => {
    detect(img: ImageBitmapSource): Promise<Array<{ rawValue: string }>>;
  };
  jsQR?: (datos: Uint8ClampedArray, ancho: number, alto: number, opciones?: {
    inversionAttempts?: "dontInvert" | "onlyInvert" | "attemptBoth" | "invertFirst";
  }) => { data: string } | null;
  qrcode?: (version: number, correccion: "L" | "M" | "Q" | "H") => {
    addData(texto: string): void;
    make(): void;
    getModuleCount(): number;
    isDark(fila: number, columna: number): boolean;
    createDataURL(tamano?: number, margen?: number): string;
  };
  showDirectoryPicker?(opciones?: { id?: string; mode?: "read" | "readwrite" }): Promise<FileSystemDirectoryHandle>;
  Tesseract?: {
    createWorker(idioma: string, modo: number, opciones: {
      workerPath: string; corePath: string; langPath: string; workerBlobURL: boolean;
      logger: (m: { status: string; progress: number }) => void;
    }): Promise<LectorOCR>;
  };
}

interface PalabraOCR {
  text: string;
  confidence?: number;
  bbox: { x0: number; x1: number; y0: number; y1: number };
}

interface LectorOCR {
  setParameters(parametros: { tessedit_pageseg_mode: string; preserve_interword_spaces?: string }): Promise<unknown>;
  recognize(imagen: HTMLCanvasElement): Promise<{ data: { text: string; words?: PalabraOCR[]; lines?: PalabraOCR[] } }>;
}
