#!/bin/bash

# Salir inmediatamente si un comando falla
set -e

# --- Configuración ---
# Lee las variables de entorno necesarias. Si no están definidas, el script fallará.
# El nombre de la función Lambda en AWS que se va a actualizar.
LAMBDA_FUNCTION_NAME="${LAMBDA_FUNCTION_NAME?ERROR: La variable de entorno LAMBDA_FUNCTION_NAME no está definida}"
# La región de AWS donde se encuentra la función Lambda.
AWS_REGION="${AWS_REGION?ERROR: La variable de entorno AWS_REGION no está definida}"

# Nombre del archivo ZIP generado por el script de empaquetado.
PACKAGE_FILE="lambda.zip"

# --- Verificación ---
# Comprueba si el archivo ZIP del paquete existe antes de intentar desplegar.
echo "Verificando la existencia del paquete en $PACKAGE_FILE..."
if [ ! -f "$PACKAGE_FILE" ]; then
  echo "ERROR: El archivo del paquete $PACKAGE_FILE no fue encontrado."
  echo "Asegúrate de ejecutar primero el script de empaquetado."
  exit 1
fi


# Construir la ruta S3 según la estructura específica del bucket
S3_PATH="scripts/${ENV_SUFFIX}/compute/lambda/${LAMBDA_FUNCTION_NAME}/lambda.zip"

# --- Cargar en S3 ---
echo "Cargando $PACKAGE_FILE en S3: $S3_PATH"
aws s3 cp "$PACKAGE_FILE" "s3://$S3_BUCKET/$S3_PATH"

# --- Finalizado ---
echo "¡Carga en S3 completada con éxito para la función $LAMBDA_FUNCTION_NAME!"
