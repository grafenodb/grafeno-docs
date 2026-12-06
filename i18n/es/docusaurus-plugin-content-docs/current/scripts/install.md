---
title: Instalar
description: install.sh en Linux y los parámetros desatendidos del instalador de Windows, con cada opción, variable de entorno y ejemplo.
---

# Instalar

Dos scripts instalan el motor: `install.sh` en Linux y el `.exe` de instalación en Windows. Ambos pueden ejecutarse sin preguntas, así que el mismo comando sirve en una máquina o en automatización. [Instalar Grafeno](../get-started/install.md) da la versión corta; esta página lista todo lo que aceptan.

## `install.sh` (Linux) {#install-sh}

`install.sh` está en la raíz del repositorio del motor. Instala Grafeno en Linux, x86_64 o aarch64, y comprueba cada descarga contra su SHA-256 (y contra su firma cuando se conoce una clave).

```bash
curl -fsSL https://raw.githubusercontent.com/grafenodb/grafeno/main/install.sh | sudo sh
```

### Qué elige

| Lo ejecutas | En | Instala |
| --- | --- | --- |
| Como root | Debian, Ubuntu y derivadas | El `.deb`: el usuario `grafeno`, la instancia predeterminada (`/etc/grafeno/grafeno.toml` con un token nuevo) y su servicio de systemd, arrancado |
| Como root | RHEL, AlmaLinux, Rocky, Fedora, CentOS Stream, Amazon Linux | El `.rpm`, con lo mismo |
| Como root | Cualquier otra distribución, o con `--binary` | El binario estático en `/usr/local/bin` |
| Sin root | Cualquier distribución | El binario estático en `~/.local/bin` |

Cuando instala el paquete, primero intenta el repositorio APT o DNF firmado de Grafeno, para que las actualizaciones lleguen con las del sistema (`apt upgrade`, `dnf upgrade`). Si el repositorio no responde, o con `--no-repo`, instala el archivo del paquete de la versión.

### Opciones

Cada opción tiene también una variable de entorno, cómoda cuando el script llega por una tubería.

| Opción | Variable | Predeterminado | Significado |
| --- | --- | --- | --- |
| `--version X.Y.Z` | `GRAFENO_VERSION` | `latest` | Una versión concreta (`0.8.1` o `v0.8.1`) |
| `--binary` | `GRAFENO_METHOD=binary` | `auto` | El binario, no el paquete |
| `--no-repo` | `GRAFENO_REPO=0` | `1` | El archivo del paquete de la versión, sin agregar el repositorio |
| `--prefix DIR` | `GRAFENO_PREFIX` | `/usr/local/bin` como root, `~/.local/bin` si no | Dónde va el binario (implica el binario) |
| `--service` | | no | Con el binario: también los ajustes y un servicio (ver abajo) |
| `--no-start` | | no | Instala y configura, pero deja el servicio detenido |
| `-h`, `--help` | | | Imprime la cabecera del script |

Tres variables más, para espejos y pruebas:

| Variable | Predeterminado | Significado |
| --- | --- | --- |
| `GRAFENO_BASE_URL` | `https://github.com/grafenodb/grafeno/releases` | De dónde se descargan las versiones |
| `GRAFENO_REPO_URL` | `https://grafenodb.github.io/grafeno` | Dónde están los repositorios APT y DNF |
| `GRAFENO_MINISIGN_KEY` | vacía | La clave pública minisign con la que verificar las descargas (necesita `minisign` instalado) |

### Qué cambia

- **Paquete**: lo que instala el paquete (ver [Paquetes de Linux](./linux-packages.md#setupsh)): `/usr/bin/grafeno`, el usuario de sistema `grafeno`, `/etc/grafeno`, `/var/lib/grafeno`, las unidades del servicio y la instancia predeterminada. Con el repositorio también escribe `/etc/apt/keyrings/grafeno.asc` y `/etc/apt/sources.list.d/grafeno.list`, o `/etc/yum.repos.d/grafeno.repo`.
- **Binario**: solo el archivo `grafeno` en el prefijo.
- **Binario con `--service`, como root**: además `/usr/share/grafeno/setup.sh` y `stop-all.sh`, las unidades en `/etc/systemd/system` apuntando al prefijo, y la instancia predeterminada, como hace el paquete.
- **Binario con `--service`, sin root**: los ajustes en `~/.config/grafeno/grafeno.toml`, los datos en `~/.local/share/grafeno` y un servicio de usuario de systemd confinado en `~/.config/systemd/user/grafeno.service` (las variables `XDG_CONFIG_HOME` y `XDG_DATA_HOME` los mueven).

Las descargas van a una carpeta temporal que se borra al final.

### Ejemplos

El paquete, última versión, servicio arrancado:

```bash
curl -fsSL https://raw.githubusercontent.com/grafenodb/grafeno/main/install.sh | sudo sh
```

Una versión concreta, configurada pero sin arrancar, del archivo de la versión en lugar del repositorio:

```bash
curl -fsSL https://raw.githubusercontent.com/grafenodb/grafeno/main/install.sh \
  | sudo GRAFENO_VERSION=0.8.1 GRAFENO_REPO=0 sh -s -- --no-start
```

Cuando el script es un archivo, las opciones van después:

```bash
sudo sh install.sh --version 0.8.1 --no-start
```

Termina imprimiendo la versión instalada, dónde están los ajustes y los datos, y los comandos que leen el token (`sudo grafeno config token`) y revisan la instalación (`sudo grafeno doctor`). Sin systemd (en un contenedor, por ejemplo) el paquete igual crea la instancia predeterminada e imprime el comando `grafeno serve` que la arranca.

Solo el binario, para tu usuario, sin root:

```bash
curl -fsSL https://raw.githubusercontent.com/grafenodb/grafeno/main/install.sh | sh -s -- --binary
grafeno shell --memory
```

El binario con un servicio de usuario que sigue en marcha al cerrar sesión:

```bash
curl -fsSL https://raw.githubusercontent.com/grafenodb/grafeno/main/install.sh | sh -s -- --service
loginctl enable-linger "$(id -un)"
systemctl --user status grafeno
grafeno config token --path ~/.config/grafeno/grafeno.toml
```

El binario en una carpeta a elección, como root, con el servicio del sistema:

```bash
sudo sh install.sh --binary --prefix /opt/grafeno/bin --service
```

### Cuándo se niega

| Mensaje | Por qué |
| --- | --- |
| `this script installs on Linux` | Otro sistema: en Windows usa el instalador |
| `no release for …` | Una arquitectura distinta de x86_64 y aarch64 |
| `installing the package needs root` | `GRAFENO_METHOD=package` sin root: usa `sudo` o `--binary` |
| `no package for this distribution` | Se pidió el paquete en una distribución desconocida: agrega `--binary` |
| `checksum mismatch` | La descarga está dañada o alterada; no se instaló nada |
| `--service needs systemd` | Sin systemd, instala sin `--service` y ejecuta `grafeno serve` |

## El instalador de Windows, desatendido {#the-windows-setup-unattended}

`grafeno-<versión>-windows-x64-setup.exe` pregunta, página por página, la carpeta del programa, la de datos, el puerto, si otros equipos pueden conectarse, la cuenta del servicio, el primer administrador, el servicio y el PATH. Cada respuesta es también un parámetro, así que puede instalar sin preguntas:

| Parámetro | Predeterminado | Significado |
| --- | --- | --- |
| `/VERYSILENT /SUPPRESSMSGBOXES` | | Sin ventana ni cuadros de mensaje |
| `/DIR="C:\Grafeno"` | `C:\Program Files\Grafeno` | La carpeta del programa |
| `/DATADIR="D:\GrafenoData"` | `C:\ProgramData\Grafeno\data` | La carpeta de datos |
| `/PORT=7810` | `7810` | El puerto |
| `/NETWORK=1` | `0` | Escuchar en todas las interfaces y abrir el puerto en el cortafuegos |
| `/ACCOUNT=virtual` o `system` | `virtual` | El servicio corre como `NT SERVICE\Grafeno` (solo las carpetas de Grafeno) o como LocalSystem |
| `/ADMIN=admin` | `admin` | El nombre del primer administrador |
| `/ADMINPASSWORD=…` | vacía | Su contraseña; sin ella no se crea administrador (el token sirve hasta que haya uno) |
| `/TASKS="service,path"` | ambas | Registrar el servicio, agregar `grafeno` al PATH del sistema |

Los ajustes siempre van a `C:\ProgramData\Grafeno\grafeno.toml`, con un token nuevo. Una actualización (un instalador más nuevo sobre uno anterior) conserva los ajustes, los datos y la cuenta del servicio, y se salta esas preguntas.

```powershell
.\grafeno-0.8.1-windows-x64-setup.exe /VERYSILENT /SUPPRESSMSGBOXES `
  /DATADIR="D:\GrafenoData" /PORT=7810 /NETWORK=0 /TASKS="service,path"
grafeno config token
```

Sin el servicio, para un programa que arrancas tú:

```powershell
.\grafeno-0.8.1-windows-x64-setup.exe /VERYSILENT /SUPPRESSMSGBOXES /TASKS="path"
```

Desinstalar conserva los ajustes y los datos. Para quitarlos también, sin preguntas:

```powershell
& "C:\Program Files\Grafeno\unins000.exe" /VERYSILENT /PURGE=1
```

El mismo instalador se instala con `winget install GrafenoDB.Grafeno`. Cómo se construye está en [Paquetes de Windows](./windows-packages.md#the-setup-grafenoiss).

## Después de instalar

```bash
sudo grafeno doctor                 # ajustes, carpetas, base, puerto, servicio
sudo grafeno config token           # el token para el Studio y los clientes
sudo grafeno setup --instance team  # otra instancia en la misma máquina
```

Consulta [Ajustes desde scripts](./settings.md) para cambiar cualquier ajuste por comando, e [Instancias](../operations/instances.md) para `grafeno setup`.
