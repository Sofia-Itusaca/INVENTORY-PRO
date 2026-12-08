# INVENTORY-PRO — Despliegue Blue-Green

**Sistema de gestión de inventario | V1.0.0 y V2.0.0**

## 1. Descripción del proyecto

INVENTORY-PRO es un sistema web de gestión de inventario desarrollado con React, Vite, Tailwind CSS, Node.js, Express y PostgreSQL.

El proyecto demuestra la estrategia de despliegue Blue-Green mediante dos versiones independientes de la aplicación. Un gateway NGINX controla el tráfico y permite seleccionar qué versión recibe las solicitudes.

El objetivo es desplegar una actualización, validar la nueva versión y demostrar el procedimiento de rollback hacia la versión anterior.

## 2. Versiones del sistema

### BLUE — V1.0.0

- Dashboard e indicadores básicos.
- Gestión de productos.
- Gestión de categorías.
- Consulta de existencias.
- Productos activos e inactivos.
- Administración del stock inicial.

### GREEN — V2.0.0

Conserva las funcionalidades de V1 e incorpora:

- Registro de entradas de inventario.
- Registro de salidas de inventario.
- Consulta del historial de movimientos.
- Validación de cantidades y disponibilidad de stock.
- Registro de saldos iniciales.
- Protección de la integridad del historial.

## 3. Arquitectura tecnológica

| Componente | Tecnología |
|---|---|
| Frontend | React 18, Vite y Tailwind CSS |
| Backend | Node.js y Express |
| Base de datos | PostgreSQL 16 |
| Contenedores | Docker |
| Gateway | NGINX |
| Control de versiones | Git y GitHub |
| Estrategia | Blue-Green Deployment |

### Arquitectura de demostración

El navegador accede a una única dirección:

`http://localhost:8081`

El gateway NGINX dirige las solicitudes hacia BLUE o GREEN según el archivo:

`infrastructure/nginx/active-version.demo.conf`

La demostración utiliza un PostgreSQL independiente con dos bases de datos:

- `inventario_db`: entorno BLUE.
- `inventario_test_v2`: entorno GREEN.

Los dos entornos tienen bases de datos separadas para evitar que las pruebas de GREEN modifiquen los datos de BLUE.

## 4. Requisitos previos

- Windows 10 u 11.
- Docker Desktop instalado y funcionando.
- Docker Compose disponible mediante Docker Desktop.
- Git instalado.
- PowerShell.
- Conexión a Internet para descargar imágenes base y dependencias.

Docker Desktop debe estar iniciado antes de ejecutar los comandos de preparación.

## 5. Clonar el repositorio

Abrir PowerShell y ejecutar:

```powershell
git clone https://github.com/Sofia-Itusaca/INVENTORY.git
cd INVENTORY
```

Recuperar las etiquetas de versiones:

```powershell
git fetch --tags
```

Cambiar a la rama de desarrollo V2:

```powershell
git checkout develop/v2.0
```

Verificar la rama y el tag:

```powershell
git branch --show-current
git tag -l v1.0.0
```

La rama esperada es `develop/v2.0` y debe existir el tag `v1.0.0`, que identifica el código original de BLUE.

## 6. Configurar las variables de entorno

Crear el archivo privado de configuración a partir de la plantilla:

```powershell
Copy-Item .env.demo.example .env.demo
```

Editar el archivo:

```powershell
notepad .env.demo
```

Configurar sus variables:

```env
DEMO_POSTGRES_USER=inventory
DEMO_POSTGRES_PASSWORD=CAMBIAR_POR_UNA_CLAVE_PROPIA
DEMO_HTTP_PORT=8081
```

La contraseña debe ser alfanumérica para evitar problemas con la URL de conexión utilizada por el backend.

El archivo `.env.demo` contiene credenciales locales y no debe publicarse en GitHub. La plantilla `.env.demo.example` sí forma parte del repositorio.

## 7. Preparar y construir las imágenes

Desde la raíz del repositorio, ejecutar:

```powershell
.\scripts\prepare-demo.ps1
```

El script comprueba:

- Disponibilidad de Git.
- Disponibilidad de Docker.
- Existencia del tag `v1.0.0`.
- Rama activa `develop/v2.0`.
- Existencia del archivo `.env.demo`.
- Disponibilidad de los Dockerfiles y archivos necesarios.
- Validez de la configuración de Docker Compose.

Después construye localmente las imágenes de BLUE y GREEN.

Las imágenes utilizadas son:

- `inventory-demo-backend:v1.0.0`
- `inventory-demo-frontend:v1.0.0`
- `inventory-demo-backend:v2.0.0`
- `inventory-demo-frontend:v2.0.0`

La construcción no inicia ni detiene contenedores.

## 8. Iniciar la demostración

Una vez terminada la construcción, ejecutar:

```powershell
docker compose --env-file .env.demo -f docker-compose.demo.yml up -d
```

Consultar el estado de los servicios:

```powershell
docker compose --env-file .env.demo -f docker-compose.demo.yml ps
```

Consultar la versión activa:

```powershell
Invoke-RestMethod http://localhost:8081/version
```

Respuesta esperada inicialmente:

```json
{
  "version": "1.0.0",
  "environment": "blue"
}
```

Acceder desde el navegador:

`http://localhost:8081`

## 9. Seleccionar la versión activa

El archivo que controla el tráfico de la demostración es:

`infrastructure/nginx/active-version.demo.conf`

### Activar BLUE V1.0.0

```nginx
map $host $active_color {
    default blue;
}
```

### Activar GREEN V2.0.0

```nginx
map $host $active_color {
    default green;
}
```

Después de modificar y guardar el archivo, validar la configuración:

```powershell
docker compose --env-file .env.demo -f docker-compose.demo.yml exec demo-gateway nginx -t
```

Si la validación es correcta, aplicar el cambio:

```powershell
docker compose --env-file .env.demo -f docker-compose.demo.yml exec demo-gateway nginx -s reload
```

Verificar la versión activa:

```powershell
Invoke-RestMethod http://localhost:8081/version
```

La respuesta debe mostrar la versión seleccionada.

## 10. Procedimiento de rollback

El rollback permite regresar de GREEN V2.0.0 a BLUE V1.0.0.

1. Abrir `infrastructure/nginx/active-version.demo.conf`.
2. Cambiar `default green;` por `default blue;`.
3. Guardar el archivo.
4. Validar la configuración de NGINX.
5. Recargar NGINX.
6. Consultar `http://localhost:8081/version`.
7. Comprobar que la respuesta indique BLUE V1.0.0.

El procedimiento cambia el enrutamiento del tráfico. No elimina los contenedores GREEN ni su base de datos.

## 11. Verificación y registros

Consultar los servicios:

```powershell
docker compose --env-file .env.demo -f docker-compose.demo.yml ps
```

Consultar los registros:

```powershell
docker compose --env-file .env.demo -f docker-compose.demo.yml logs
```

Consultar únicamente los registros del gateway:

```powershell
docker compose --env-file .env.demo -f docker-compose.demo.yml logs demo-gateway
```

Verificar la configuración de Compose:

```powershell
docker compose --env-file .env.demo -f docker-compose.demo.yml config -q
```

## 12. Detener la demostración

Para detener los servicios sin eliminar los volúmenes ni los datos:

```powershell
docker compose --env-file .env.demo -f docker-compose.demo.yml stop
```

Para volver a iniciar los servicios posteriormente:

```powershell
docker compose --env-file .env.demo -f docker-compose.demo.yml up -d
```

Los datos de las bases de datos se conservan en los volúmenes de la demostración.

No se debe utilizar `docker compose down -v` si se desea conservar la información almacenada.

## 13. Pruebas automatizadas

Desde la raíz del proyecto:

```powershell
npm test
```

Resultados registrados durante la validación del proyecto:

- Backend: 4 pruebas aprobadas.
- Frontend: 3 pruebas aprobadas.
- Total: 7 pruebas aprobadas.

Estos resultados corresponden a la ejecución documentada durante el desarrollo y pueden volver a comprobarse ejecutando el comando anterior.

## 14. Consideraciones de seguridad y datos

- No se incluyen credenciales reales en el repositorio.
- `.env.demo` está excluido mediante `.gitignore`.
- `.env.demo.example` proporciona una plantilla de configuración.
- BLUE y GREEN utilizan bases de datos independientes.
- Las imágenes se construyen localmente.
- Los backups no forman parte del código fuente publicado.
- No se deben eliminar los volúmenes durante las pruebas si se desea conservar los datos.
- El sistema está orientado a demostraciones y entornos locales, no a exposición directa a Internet.

## 15. Información del proyecto

**Proyecto:** INVENTORY-PRO

**Repositorio:** https://github.com/Sofia-Itusaca/INVENTORY

**Rama de desarrollo:** `develop/v2.0`

**Versión inicial:** `v1.0.0`

**Versión actualizada:** `v2.0.0`

**Estrategia:** Blue-Green Deployment

**Objetivo académico:** demostrar la construcción, despliegue, selección de versiones y recuperación mediante rollback.
