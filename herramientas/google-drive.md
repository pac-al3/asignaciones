# Conectar Atril con Google Drive (una vez)

Sirve para que, al entregar y devolver territorios, se apunte solo en el S-13 de Word que está en el Drive.
Atril solo puede ver los archivos que elijas con el selector de Google (permiso «drive.file»).

1. Entra en https://console.cloud.google.com con tu cuenta de Google y crea un proyecto llamado «Atril».
2. **APIs y servicios › Biblioteca**: activa **Google Drive API** y **Google Picker API**.
3. **APIs y servicios › Pantalla de consentimiento de OAuth** (o «Google Auth Platform»): tipo **Externo**, nombre «Atril»,
   tu correo. En **Público / Usuarios de prueba**, añade tu correo (y el de quien más lleve los territorios).
   En **Acceso a los datos**, añade el permiso `.../auth/drive.file`.
4. **APIs y servicios › Credenciales › Crear credenciales › ID de cliente de OAuth**: tipo **Aplicación web**.
   En «Orígenes de JavaScript autorizados» pon `https://pac-al3.github.io`. Copia el **ID de cliente**.
5. **Crear credenciales › Clave de API**. Edítala: «Restricciones de aplicaciones» › **Sitios web** ›
   `https://pac-al3.github.io/*`; «Restricciones de API» › Google Picker API y Google Drive API. Copia la clave.
6. En **Configuración del proyecto** (rueda de arriba) copia el **Número del proyecto**.
7. Pon los tres en `js/config.js` (`GOOGLE_CLIENT_ID`, `GOOGLE_API_KEY`, `GOOGLE_PROYECTO`) y publica una versión.
   Son datos públicos: solo funcionan desde la web de la app y cada persona da permiso con su cuenta.
