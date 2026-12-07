/*
 * ⚠️ BORRADOR — PENDIENTE DE REVISIÓN LEGAL.
 * Datos de Intellix tomados del pie de intellix.com.ar (dic-2026).
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage, LegalSection, legalLink } from '@/components/legal';

export const metadata: Metadata = {
  title: 'Política de Privacidad · HandicApp',
  description: 'Cómo HandicApp trata tus datos personales.',
};

// Página pública (sin login) — requerida por App Store / Google Play.
export default function PrivacidadPage() {
  return (
    <LegalPage title="Política de privacidad" updated="7 de diciembre de 2026">
      <LegalSection title="1. Quiénes somos">
        <p>
          HandicApp es una plataforma de gestión ecuestre (web y aplicación móvil) que permite
          administrar caballos, su historial sanitario, eventos, entrenamientos, contratos y la
          operación de caballerizas. Esta política explica qué datos personales tratamos, con qué
          finalidad y cuáles son tus derechos.
        </p>
        <p>
          Responsable del tratamiento: <strong>Intellix S. Cap. I Secc. IV</strong>,
          CUIT 30-71963894-1, domicilio en 11 de Septiembre 105, Pergamino, provincia de Buenos Aires,
          República Argentina. Contacto: <a href="mailto:hola@intellix.com.ar" className={legalLink}>hola@intellix.com.ar</a>.
        </p>
      </LegalSection>

      <LegalSection title="2. Qué datos recopilamos">
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Datos de cuenta:</strong> nombre, correo electrónico, contraseña (cifrada), rol y, opcionalmente, teléfono.</li>
          <li><strong>Perfil:</strong> foto de avatar, foto de portada y, en el caso de veterinarios, número de matrícula y provincia.</li>
          <li><strong>Datos de tus caballos:</strong> nombre, raza, sexo, fecha de nacimiento, pelaje, número de registro/microchip, pedigrí y documentación asociada.</li>
          <li><strong>Registros operativos:</strong> eventos de salud, gastos, entrenamientos, tareas, rutinas diarias, notas y fotos de actividad.</li>
          <li><strong>Contratos:</strong> textos, firmas electrónicas (imagen del trazo), fecha y nombre del firmante.</li>
          <li><strong>Imágenes:</strong> fotos que subís de caballos, tareas o documentos.</li>
          <li><strong>Datos técnicos:</strong> información del dispositivo, token de notificaciones push y registros de uso necesarios para el funcionamiento y la seguridad.</li>
        </ul>
      </LegalSection>

      <LegalSection title="3. Para qué usamos tus datos">
        <ul className="list-disc space-y-1 pl-5">
          <li>Brindar el servicio: gestionar tus caballos, eventos, agenda, contratos y la operación de la caballeriza.</li>
          <li>Autenticarte y mantener tu sesión de forma segura.</li>
          <li>Enviarte avisos y recordatorios (por ejemplo, vencimientos sanitarios) por la app y por correo.</li>
          <li>Mejorar la aplicación y prevenir fraudes o abusos.</li>
        </ul>
      </LegalSection>

      <LegalSection title="4. Base legal y consentimiento">
        <p>
          Tratamos tus datos con tu consentimiento y para la ejecución del servicio que solicitás,
          conforme a la Ley N.º 25.326 de Protección de los Datos Personales de la República
          Argentina. Podés retirar tu consentimiento en cualquier momento borrando tu cuenta o
          escribiéndonos.
        </p>
      </LegalSection>

      <LegalSection title="5. Con quién compartimos datos (proveedores)">
        <p>Para operar usamos proveedores que tratan datos por cuenta nuestra, solo para lo indicado:</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li><strong>Cloudinary</strong> — almacenamiento de imágenes, documentos y firmas.</li>
          <li><strong>Resend</strong> — envío de correos electrónicos (verificación, recuperación de contraseña, avisos).</li>
          <li><strong>Expo</strong> — envío de notificaciones push a la aplicación móvil.</li>
          <li><strong>Sentry</strong> — diagnóstico de errores de la aplicación.</li>
          <li><strong>Anthropic</strong> (u <strong>OpenAI</strong>, según la configuración) — lectura de fotos de documentos sanitarios (libreta, certificados, análisis), solo cuando usás «Cargar desde foto». La imagen se envía al proveedor para leerla y la respuesta vuelve a HandicApp; no se guarda nada hasta que lo confirmás.</li>
          <li><strong>Hosting</strong> — los servidores y la base de datos de HandicApp están alojados en Argentina.</li>
        </ul>
        <p className="mt-2">
          No vendemos tus datos personales. Solo los compartimos con estos proveedores en la medida
          necesaria para prestar el servicio, o cuando la ley lo exija.
        </p>
      </LegalSection>

      <LegalSection title="6. Permisos del dispositivo">
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Cámara:</strong> para sacar fotos de caballos, tareas o documentos. Solo se usa cuando lo activás.</li>
          <li><strong>Galería de fotos:</strong> para adjuntar imágenes que ya tenés en tu dispositivo.</li>
          <li><strong>Notificaciones:</strong> para enviarte avisos y recordatorios (si las habilitás).</li>
        </ul>
        <p className="mt-2">Podés revocar estos permisos en cualquier momento desde la configuración de tu dispositivo.</p>
      </LegalSection>

      <LegalSection title="7. Transferencias internacionales">
        <p>
          Algunos proveedores (Cloudinary, Resend, Meta, Expo, Sentry, Anthropic u OpenAI) pueden almacenar o procesar
          datos fuera de Argentina, principalmente en Estados Unidos. Por
          ejemplo: tus fotos y documentos se guardan en Cloudinary, los correos salen por Resend y
          los informes de errores van a Sentry. Es una transferencia internacional de datos: la
          hacemos solo con proveedores que se obligan por contrato a protegerlos y aplicamos las
          medidas de resguardo que exige la Ley N.º 25.326.
        </p>
      </LegalSection>

      <LegalSection title="8. Conservación">
        <p>
          Conservamos tus datos mientras tu cuenta esté activa y durante el plazo necesario para
          cumplir obligaciones legales o contractuales. Si borrás tu cuenta, borramos o
          anonimizamos tus datos personales, salvo lo que debamos conservar por ley.
        </p>
        <p>
          <strong>Libreta sanitaria y registro de auditoría: 10 años.</strong> Los registros
          sanitarios de los caballos (vacunas, análisis, certificados) y el registro de quién los
          cargó o cambió se conservan 10 años aunque borres tu cuenta o el caballo. Es una
          obligación sanitaria (Res. SENASA 831/2026, art. 21). En ese caso queda tu nombre como
          firmante y, si sos veterinario, tu matrícula y CUIT; el resto de tus datos se borra.
        </p>
      </LegalSection>

      <LegalSection title="9. Tus derechos y cómo pedir la baja">
        <p>
          Como titular de los datos, tenés derecho a acceder, rectificar, actualizar y suprimir tus
          datos personales.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Baja de la cuenta:</strong> desde <strong>Perfil &gt; Cuenta &gt; Borrar
            cuenta</strong>, en la web o en la app. Se borran tus datos personales y los caballos a tu nombre y
            no se puede deshacer. La libreta sanitaria y la auditoría se conservan 10 años (ver Conservación).
          </li>
          <li>
            <strong>Por correo:</strong> escribinos a <a href="mailto:hola@intellix.com.ar" className={legalLink}>hola@intellix.com.ar</a> desde
            el email de tu cuenta para ejercer cualquiera de estos derechos.
          </li>
        </ul>
        <p className="text-[13px] leading-[18px] text-label-3">
          La Agencia de Acceso a la Información Pública (AAIP), en su carácter de Órgano de Control
          de la Ley N.º 25.326, tiene la atribución de atender las denuncias y reclamos que se
          interpongan con relación al incumplimiento de las normas sobre protección de datos
          personales.
        </p>
      </LegalSection>

      <LegalSection title="10. Seguridad">
        <p>
          Aplicamos medidas técnicas y organizativas razonables para proteger tus datos: cifrado de
          contraseñas, conexiones HTTPS y control de acceso por roles. Ningún sistema es
          completamente infalible, pero trabajamos para mantener tus datos seguros.
        </p>
      </LegalSection>

      <LegalSection title="11. Menores">
        <p>
          HandicApp está destinada a personas mayores de edad o profesionales del ámbito ecuestre.
          No recopilamos deliberadamente datos de menores de edad.
        </p>
      </LegalSection>

      <LegalSection title="12. Cambios en esta política">
        <p>
          Podemos actualizar esta política. Publicamos la versión vigente en esta misma página con
          su fecha de actualización. El uso del servicio también se rige por los{' '}
          <Link href="/terminos" className={legalLink}>Términos y condiciones</Link>.
        </p>
      </LegalSection>

      <LegalSection title="13. Contacto">
        <p>
          Ante cualquier consulta sobre esta política o el tratamiento de tus datos, escribinos a{' '}
          <a href="mailto:hola@intellix.com.ar" className={legalLink}>hola@intellix.com.ar</a>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
