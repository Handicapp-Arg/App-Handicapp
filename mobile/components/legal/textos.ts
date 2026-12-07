/**
 * Términos y Privacidad para la pantalla nativa `app/legal.tsx`.
 *
 * ⚠️ BORRADOR — PENDIENTE DE REVISIÓN LEGAL. Es copia textual de la web
 * (`frontend/src/app/terminos/page.tsx` y `privacidad/page.tsx`): si cambia
 * allá, cambia acá. Marcas en línea: `**negrita**`, `[texto](doc:privacidad)`
 * (enlace al otro documento) y el correo de contacto se vuelve enlace solo.
 */
export type BloqueLegal = { p: string } | { ul: string[] } | { nota: string };
export type SeccionLegal = { titulo: string; bloques: BloqueLegal[] };
export type DocLegal = { barra: string; titulo: string; actualizado: string; secciones: SeccionLegal[] };

export const CORREO_LEGAL = 'hola@intellix.com.ar';

const terminos: DocLegal = {
  barra: 'Términos',
  titulo: 'Términos y condiciones de uso',
  actualizado: '5 de diciembre de 2026',
  secciones: [
    {
      titulo: '1. Quiénes somos',
      bloques: [
        { p: 'HandicApp es un servicio de **Intellix S. Cap. I Secc. IV**, CUIT 30-71963894-1, con domicilio en 11 de Septiembre 105, Pergamino, provincia de Buenos Aires, República Argentina (en adelante, “Intellix” o “nosotros”). Contacto: hola@intellix.com.ar.' },
        { p: 'Al crear una cuenta o usar HandicApp (web o aplicación móvil) aceptás estos términos. Si no estás de acuerdo, no uses el servicio.' },
      ],
    },
    {
      titulo: '2. Objeto del servicio',
      bloques: [
        { p: 'HandicApp es una herramienta de gestión equina: permite registrar caballos, su historial sanitario, eventos, agenda, entrenamientos, rutinas, contratos y facturación, y coordinar el trabajo entre propietarios, caballerizas, veterinarios y su equipo.' },
        { p: 'Podemos agregar, cambiar o discontinuar funciones.' },
      ],
    },
    {
      titulo: '3. Cuentas y roles',
      bloques: [
        {
          ul: [
            'Para usar HandicApp tenés que ser mayor de edad y dar datos verdaderos.',
            'Sos responsable de cuidar tu contraseña y de lo que se haga con tu cuenta.',
            'Cada cuenta tiene un rol (propietario, establecimiento, veterinario, encargado, jinete o peón) que define qué puede ver y hacer. Quien administra una caballeriza decide a quién invita y con qué rol, y es responsable de esas invitaciones.',
            'Los veterinarios declaran su matrícula profesional. Su validación en HandicApp es un control de apoyo y no reemplaza la verificación ante el colegio o la autoridad que corresponda.',
          ],
        },
      ],
    },
    {
      titulo: '4. Contenido que cargan los usuarios',
      bloques: [
        { p: 'Los datos, fotos, documentos y registros que cargás son tuyos (o de quien te autorizó a cargarlos). Nos das permiso para almacenarlos, procesarlos y mostrarlos a las personas que vos o tu caballeriza habiliten, solo para prestar el servicio.' },
        { p: 'Sos responsable de que lo que cargás sea veraz, de tener derecho a cargarlo y de no infringir derechos de terceros ni la ley. HandicApp no revisa el contenido antes de publicarlo, pero puede quitar lo que sea ilegal, engañoso o abusivo y suspender cuentas que incumplan estos términos.' },
      ],
    },
    {
      titulo: '5. Libretas, certificados y registros sanitarios',
      bloques: [
        { p: 'La libreta sanitaria, los certificados, semáforos de vacunas y demás constancias que genera HandicApp son **registros de apoyo** para organizar la información. **No reemplazan la documentación oficial** exigida por el SENASA ni por otras autoridades, como la Libreta Sanitaria Equina, el certificado de Anemia Infecciosa Equina (AIE) o el Documento de Tránsito electrónico (DT-e).' },
        { p: 'Los vencimientos y avisos dependen de los datos cargados. Verificá siempre la documentación oficial y consultá a tu veterinario antes de tomar decisiones sanitarias, de traslado o de competencia.' },
      ],
    },
    {
      titulo: '6. Contratos y firma electrónica',
      bloques: [
        { p: 'Los contratos firmados en HandicApp usan una **firma electrónica simple** (trazo, nombre, fecha y registro de quién firmó), en los términos de la Ley N.º 25.506. **No es una firma digital certificada**. HandicApp no es parte de esos contratos ni garantiza su contenido o su cumplimiento: la relación es entre quienes los firman.' },
      ],
    },
    {
      titulo: '7. Costo del servicio',
      bloques: [
        {
          ul: [
            'Hoy HandicApp se usa sin costo. Si eso cambia, te vamos a avisar con anticipación razonable y vas a poder decidir si seguís antes de que se te cobre nada.',
            'Las facturas que una caballeriza emite a sus clientes dentro de la app son responsabilidad de quien las emite.',
          ],
        },
      ],
    },
    {
      titulo: '8. Baja de cuenta',
      bloques: [
        { p: 'Podés eliminar tu cuenta cuando quieras desde **Perfil > Borrar cuenta**. Se borran tus datos personales y los caballos a tu nombre y no se puede deshacer, salvo la información que debamos conservar por ley.' },
        { p: 'Podemos suspender o dar de baja cuentas que incumplan estos términos o se usen para fraude o abuso.' },
      ],
    },
    {
      titulo: '9. Limitación de responsabilidad',
      bloques: [
        { p: 'Hacemos lo razonable para que HandicApp funcione bien y de forma segura, pero el servicio se presta “tal como está” y puede tener interrupciones o errores. En la medida que permita la ley, Intellix no responde por daños indirectos, lucro cesante, pérdida de datos causada por terceros, decisiones tomadas en base a datos cargados por los usuarios, ni por la relación entre usuarios (propietarios, caballerizas, veterinarios, etc.).' },
        { p: 'Nada de esto limita los derechos que te reconoce la Ley N.º 24.240 de Defensa del Consumidor cuando corresponda.' },
      ],
    },
    {
      titulo: '10. Datos personales',
      bloques: [
        { p: 'Cómo tratamos tus datos está en la [Política de privacidad](doc:privacidad), que forma parte de estos términos.' },
      ],
    },
    {
      titulo: '11. Cambios en los términos',
      bloques: [
        { p: 'Podemos actualizar estos términos. Publicamos la versión vigente en esta página y, si el cambio es importante, te avisamos en la app o por correo. Seguir usando HandicApp después del cambio implica aceptarlo.' },
      ],
    },
    {
      titulo: '12. Ley aplicable y jurisdicción',
      bloques: [
        { p: 'Estos términos se rigen por las leyes de la República Argentina. Ante cualquier conflicto serán competentes los tribunales ordinarios correspondientes al domicilio del usuario cuando sea consumidor, o en su defecto los de la ciudad de Pergamino, provincia de Buenos Aires.' },
      ],
    },
    {
      titulo: '13. Contacto',
      bloques: [{ p: 'Consultas sobre estos términos: hola@intellix.com.ar.' }],
    },
  ],
};

const privacidad: DocLegal = {
  barra: 'Privacidad',
  titulo: 'Política de privacidad',
  actualizado: '7 de diciembre de 2026',
  secciones: [
    {
      titulo: '1. Quiénes somos',
      bloques: [
        { p: 'HandicApp es una plataforma de gestión ecuestre (web y aplicación móvil) que permite administrar caballos, su historial sanitario, eventos, entrenamientos, contratos y la operación de caballerizas. Esta política explica qué datos personales tratamos, con qué finalidad y cuáles son tus derechos.' },
        { p: 'Responsable del tratamiento: **Intellix S. Cap. I Secc. IV**, CUIT 30-71963894-1, domicilio en 11 de Septiembre 105, Pergamino, provincia de Buenos Aires, República Argentina. Contacto: hola@intellix.com.ar.' },
      ],
    },
    {
      titulo: '2. Qué datos recopilamos',
      bloques: [
        {
          ul: [
            '**Datos de cuenta:** nombre, correo electrónico, contraseña (cifrada), rol y, opcionalmente, teléfono.',
            '**Perfil:** foto de avatar, foto de portada y, en el caso de veterinarios, número de matrícula y provincia.',
            '**Datos de tus caballos:** nombre, raza, sexo, fecha de nacimiento, pelaje, número de registro/microchip, pedigrí y documentación asociada.',
            '**Registros operativos:** eventos de salud, gastos, entrenamientos, tareas, rutinas diarias, notas y fotos de actividad.',
            '**Contratos:** textos, firmas electrónicas (imagen del trazo), fecha y nombre del firmante.',
            '**Imágenes:** fotos que subís de caballos, tareas o documentos.',
            '**Datos técnicos:** información del dispositivo, token de notificaciones push y registros de uso necesarios para el funcionamiento y la seguridad.',
          ],
        },
      ],
    },
    {
      titulo: '3. Para qué usamos tus datos',
      bloques: [
        {
          ul: [
            'Brindar el servicio: gestionar tus caballos, eventos, agenda, contratos y la operación de la caballeriza.',
            'Autenticarte y mantener tu sesión de forma segura.',
            'Enviarte avisos y recordatorios (por ejemplo, vencimientos sanitarios) por la app y por correo.',
            'Mejorar la aplicación y prevenir fraudes o abusos.',
          ],
        },
      ],
    },
    {
      titulo: '4. Base legal y consentimiento',
      bloques: [
        { p: 'Tratamos tus datos con tu consentimiento y para la ejecución del servicio que solicitás, conforme a la Ley N.º 25.326 de Protección de los Datos Personales de la República Argentina. Podés retirar tu consentimiento en cualquier momento eliminando tu cuenta o escribiéndonos.' },
      ],
    },
    {
      titulo: '5. Con quién compartimos datos (proveedores)',
      bloques: [
        { p: 'Para operar usamos proveedores que tratan datos por cuenta nuestra, solo para lo indicado:' },
        {
          ul: [
            '**Cloudinary** — almacenamiento de imágenes, documentos y firmas.',
            '**Resend** — envío de correos electrónicos (verificación, recuperación de contraseña, avisos).',
            '**Expo** — envío de notificaciones push a la aplicación móvil.',
            '**Sentry** — diagnóstico de errores de la aplicación.',
            '**Anthropic** (u **OpenAI**, según la configuración) — lectura de fotos de documentos sanitarios (libreta, certificados, análisis), solo cuando usás «Cargar desde foto». La imagen se envía al proveedor para leerla y la respuesta vuelve a HandicApp; no se guarda nada hasta que lo confirmás.',
            '**Hosting** — los servidores y la base de datos de HandicApp están alojados en Argentina.',
          ],
        },
        { p: 'No vendemos tus datos personales. Solo los compartimos con estos proveedores en la medida necesaria para prestar el servicio, o cuando la ley lo exija.' },
      ],
    },
    {
      titulo: '6. Permisos del dispositivo',
      bloques: [
        {
          ul: [
            '**Cámara:** para sacar fotos de caballos, tareas o documentos. Solo se usa cuando lo activás.',
            '**Galería de fotos:** para adjuntar imágenes que ya tenés en tu dispositivo.',
            '**Notificaciones:** para enviarte avisos y recordatorios (si las habilitás).',
          ],
        },
        { p: 'Podés revocar estos permisos en cualquier momento desde la configuración de tu dispositivo.' },
      ],
    },
    {
      titulo: '7. Transferencias internacionales',
      bloques: [
        { p: 'Algunos proveedores (Cloudinary, Resend, Meta, Expo, Sentry, Anthropic u OpenAI) pueden almacenar o procesar datos fuera de Argentina, principalmente en Estados Unidos. Por ejemplo: tus fotos y documentos se guardan en Cloudinary, los correos salen por Resend y los informes de errores van a Sentry. Es una transferencia internacional de datos: la hacemos solo con proveedores que se obligan por contrato a protegerlos y aplicamos las medidas de resguardo que exige la Ley N.º 25.326.' },
      ],
    },
    {
      titulo: '8. Conservación',
      bloques: [
        { p: 'Conservamos tus datos mientras tu cuenta esté activa y durante el plazo necesario para cumplir obligaciones legales o contractuales. Si eliminás tu cuenta, borramos o anonimizamos tus datos personales, salvo lo que debamos conservar por ley.' },
        { p: '**Libreta sanitaria y registro de auditoría: 10 años.** Los registros sanitarios de los caballos (vacunas, análisis, certificados) y el registro de quién los cargó o cambió se conservan 10 años aunque borres tu cuenta o el caballo. Es una obligación sanitaria (Res. SENASA 831/2026, art. 21). En ese caso queda tu nombre como firmante y, si sos veterinario, tu matrícula y CUIT; el resto de tus datos se borra.' },
      ],
    },
    {
      titulo: '9. Tus derechos y cómo pedir la baja',
      bloques: [
        { p: 'Como titular de los datos, tenés derecho a acceder, rectificar, actualizar y suprimir tus datos personales.' },
        {
          ul: [
            '**Baja de la cuenta:** desde **Perfil > Borrar cuenta**, en la web o en la app. Se borran tus datos personales y los caballos a tu nombre y no se puede deshacer. La libreta sanitaria y la auditoría se conservan 10 años (ver Conservación).',
            '**Por correo:** escribinos a hola@intellix.com.ar desde el email de tu cuenta para ejercer cualquiera de estos derechos.',
          ],
        },
        { nota: 'La Agencia de Acceso a la Información Pública (AAIP), en su carácter de Órgano de Control de la Ley N.º 25.326, tiene la atribución de atender las denuncias y reclamos que se interpongan con relación al incumplimiento de las normas sobre protección de datos personales.' },
      ],
    },
    {
      titulo: '10. Seguridad',
      bloques: [
        { p: 'Aplicamos medidas técnicas y organizativas razonables para proteger tus datos: cifrado de contraseñas, conexiones HTTPS y control de acceso por roles. Ningún sistema es completamente infalible, pero trabajamos para mantener tus datos seguros.' },
      ],
    },
    {
      titulo: '11. Menores',
      bloques: [
        { p: 'HandicApp está destinada a personas mayores de edad o profesionales del ámbito ecuestre. No recopilamos deliberadamente datos de menores de edad.' },
      ],
    },
    {
      titulo: '12. Cambios en esta política',
      bloques: [
        { p: 'Podemos actualizar esta política. Publicamos la versión vigente en esta misma página con su fecha de actualización. El uso del servicio también se rige por los [Términos y condiciones](doc:terminos).' },
      ],
    },
    {
      titulo: '13. Contacto',
      bloques: [
        { p: 'Ante cualquier consulta sobre esta política o el tratamiento de tus datos, escribinos a hola@intellix.com.ar.' },
      ],
    },
  ],
};

export const DOCS_LEGALES = { terminos, privacidad } as const;
export type ClaveLegal = keyof typeof DOCS_LEGALES;
