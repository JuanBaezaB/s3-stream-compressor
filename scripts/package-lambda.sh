#!/bin/bash

# Salir inmediatamente si un comando falla
set -e

# --- Configuración ---
# Nombre del archivo ZIP de salida
OUTPUT_ZIP_NAME="lambda.zip"

# --- Instalar Dependencias ---
echo "Instalando dependencias..."
npm install

# --- Compilar el código ---
echo "Compilando el proyecto..."
npm run build

# --- Limpiar node_modules ---
echo "Limpiando node_modules..."
rm -rf node_modules

# --- Instalar Dependencias de Producción ---
echo "Instalando dependencias de producción..."
npm ci --omit=dev --omit=optional

# --- Limpiar ZIP anterior si existe ---
echo "Limpiando archivo ZIP anterior si existe..."
rm -f "$OUTPUT_ZIP_NAME"

# --- Crear Paquete ZIP ---
echo "Creando el archivo ZIP..."
zip -r "$OUTPUT_ZIP_NAME" dist node_modules package.json

# --- Finalizado ---
echo "¡Paquete de la Lambda creado con éxito!"
echo "Paquete disponible en: $OUTPUT_ZIP_NAME"
# Muestra información del archivo ZIP creado
ls -lh "$OUTPUT_ZIP_NAME"