export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';
export const MAX_FILE_SIZE_MB = DEMO_MODE ? 2 : 10;
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

export function validateDocumentFile(file: File): string | null {
  if (!file) {
    return 'Debes seleccionar un archivo';
  }

  const isPdf =
    file.type === 'application/pdf' ||
    file.name.toLowerCase().endsWith('.pdf');

  if (!isPdf) {
    return 'El archivo debe ser un documento PDF válido';
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `El archivo no puede superar los ${MAX_FILE_SIZE_MB} MB`;
  }

  return null;
}
