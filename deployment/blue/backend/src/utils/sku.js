export function formatSku(sequenceNumber) {
  if (!Number.isSafeInteger(sequenceNumber) || sequenceNumber < 1) {
    throw new TypeError("El correlativo debe ser un entero positivo.");
  }
  return `PROD${String(sequenceNumber).padStart(3, "0")}`;
}
