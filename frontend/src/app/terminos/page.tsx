/*
 * ⚠️ BORRADOR — PENDIENTE DE REVISIÓN LEGAL.
 * Texto de trabajo redactado para la v1. No publicar como definitivo sin que lo
 * revise un abogado. Datos de Intellix tomados del pie de intellix.com.ar (dic-2026).
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage, LegalSection, legalLink } from '@/components/legal';

export const metadata: Metadata = {
  title: 'Términos y condiciones · HandicApp',
  description: 'Condiciones de uso de HandicApp.',
};

// Página pública (sin login).
export default function TerminosPage() {
  return (
    <LegalPage title="Términos y condiciones de uso" updated="2 de diciembre de 2026">
      {/* BORRADOR — pendiente de revisión legal (ver comentario al inicio del archivo). */}

      <LegalSection title="1. Quiénes somos">
        <p>
          HandicApp es un servicio de <strong>Intellix S. Cap. I Secc. IV</strong>,
          CUIT 30-71963894-1, con domicilio en 11 de Septiembre 105, Pergamino, provincia de Buenos Aires,
          República Argentina (en adelante, &quot;Intellix&quot; o &quot;nosotros&quot;). Contacto:{' '}
          <a href="mailto:hola@intellix.com.ar" className={legalLink}>hola@intellix.com.ar</a>.
        </p>
        <p>
          Al crear una cuenta o usar HandicApp (web o aplicación móvil) aceptás estos términos. Si no
          estás de acuerdo, no uses el servicio.
        </p>
      </LegalSection>

      <LegalSection title="2. Objeto del servicio">
        <p>
          HandicApp es una herramienta de gestión equina: permite registrar caballos, su historial
          sanitario, eventos, agenda, entrenamientos, rutinas, contratos y facturación, y coordinar
          el trabajo entre propietarios, caballerizas, veterinarios y su equipo.
        </p>
        <p>
          Podemos agregar, cambiar o discontinuar funciones. Algunas secciones pueden estar
          marcadas como &quot;próximamente&quot; y no forman parte del servicio hasta que se habiliten.
        </p>
      </LegalSection>

      <LegalSection title="3. Cuentas y roles">
        <ul className="list-disc space-y-1 pl-5">
          <li>Para usar HandicApp tenés que ser mayor de edad y dar datos verdaderos.</li>
          <li>Sos responsable de cuidar tu contraseña y de lo que se haga con tu cuenta.</li>
          <li>
            Cada cuenta tiene un rol (propietario, establecimiento, veterinario, encargado, jinete
            o peón) que define qué puede ver y hacer. Quien administra una caballeriza decide a
            quién invita y con qué rol, y es responsable de esas invitaciones.
          </li>
          <li>
            Los veterinarios declaran su matrícula profesional. Su validación en HandicApp es un
            control de apoyo y no reemplaza la verificación ante el colegio o la autoridad que
            corresponda.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="4. Contenido que cargan los usuarios">
        <p>
          Los datos, fotos, documentos y registros que cargás son tuyos (o de quien te autorizó a
          cargarlos). Nos das permiso para almacenarlos, procesarlos y mostrarlos a las personas
          que vos o tu caballeriza habiliten, solo para prestar el servicio.
        </p>
        <p>
          Sos responsable de que lo que cargás sea veraz, de tener derecho a cargarlo y de no
          infringir derechos de terceros ni la ley. HandicApp no revisa el contenido antes de
          publicarlo, pero puede quitar lo que sea ilegal, engañoso o abusivo y suspender cuentas
          que incumplan estos términos.
        </p>
      </LegalSection>

      <LegalSection title="5. Libretas, certificados y registros sanitarios">
        <p>
          La libreta sanitaria, los certificados, semáforos de vacunas y demás constancias que
          genera HandicApp son <strong>registros de apoyo</strong> para organizar la información.
          <strong> No reemplazan la documentación oficial</strong> exigida por el SENASA ni por otras
          autoridades, como la Libreta Sanitaria Equina, el certificado de Anemia Infecciosa Equina
          (AIE) o el Documento de Tránsito electrónico (DT-e).
        </p>
        <p>
          Los vencimientos y avisos dependen de los datos cargados. Verificá siempre la
          documentación oficial y consultá a tu veterinario antes de tomar decisiones sanitarias,
          de traslado o de competencia.
        </p>
      </LegalSection>

      <LegalSection title="6. Contratos y firma electrónica">
        <p>
          Los contratos firmados en HandicApp usan una <strong>firma electrónica simple</strong>
          (trazo, nombre, fecha y registro de quién firmó), en los términos de la Ley N.º 25.506.
          <strong> No es una firma digital certificada</strong>. HandicApp no es parte de esos
          contratos ni garantiza su contenido o su cumplimiento: la relación es entre quienes los
          firman.
        </p>
      </LegalSection>

      <LegalSection title="7. Planes y pagos">
        <ul className="list-disc space-y-1 pl-5">
          <li>Hay un plan gratuito con límites y planes pagos con más capacidad y funciones. Los precios vigentes se muestran en la app.</li>
          <li>Los planes pagos se cobran por suscripción a través de Mercado Pago, que procesa los datos de pago. HandicApp no guarda datos de tarjetas.</li>
          <li>Podés cancelar la suscripción cuando quieras; la cancelación rige para el período siguiente.</li>
          <li>Podemos actualizar precios avisando con anticipación razonable. Si no estás de acuerdo, podés cancelar antes de que rijan.</li>
          <li>Las facturas que una caballeriza emite a sus clientes dentro de la app son responsabilidad de quien las emite.</li>
        </ul>
      </LegalSection>

      <LegalSection title="8. Baja de cuenta">
        <p>
          Podés eliminar tu cuenta cuando quieras desde <strong>Perfil &gt; Configuración &gt;
          Eliminar cuenta</strong>. Se borran tus caballos y tus datos personales y no se puede
          deshacer, salvo la información que debamos conservar por ley.
        </p>
        <p>
          Podemos suspender o dar de baja cuentas que incumplan estos términos o se usen para
          fraude o abuso.
        </p>
      </LegalSection>

      <LegalSection title="9. Limitación de responsabilidad">
        <p>
          Hacemos lo razonable para que HandicApp funcione bien y de forma segura, pero el servicio
          se presta &quot;tal como está&quot; y puede tener interrupciones o errores. En la medida
          que permita la ley, Intellix no responde por daños indirectos, lucro cesante, pérdida de
          datos causada por terceros, decisiones tomadas en base a datos cargados por los usuarios,
          ni por la relación entre usuarios (propietarios, caballerizas, veterinarios, etc.).
        </p>
        <p>
          Nada de esto limita los derechos que te reconoce la Ley N.º 24.240 de Defensa del
          Consumidor cuando corresponda.
        </p>
      </LegalSection>

      <LegalSection title="10. Datos personales">
        <p>
          Cómo tratamos tus datos está en la{' '}
          <Link href="/privacidad" className={legalLink}>Política de privacidad</Link>, que forma parte de
          estos términos.
        </p>
      </LegalSection>

      <LegalSection title="11. Cambios en los términos">
        <p>
          Podemos actualizar estos términos. Publicamos la versión vigente en esta página y, si el
          cambio es importante, te avisamos en la app o por correo. Seguir usando HandicApp después
          del cambio implica aceptarlo.
        </p>
      </LegalSection>

      <LegalSection title="12. Ley aplicable y jurisdicción">
        <p>
          Estos términos se rigen por las leyes de la República Argentina. Ante cualquier conflicto
          serán competentes los tribunales ordinarios correspondientes al domicilio del usuario
          cuando sea consumidor, o en su defecto los de la ciudad de Pergamino, provincia de Buenos Aires.
        </p>
      </LegalSection>

      <LegalSection title="13. Contacto">
        <p>
          Consultas sobre estos términos: <a href="mailto:hola@intellix.com.ar" className={legalLink}>hola@intellix.com.ar</a>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
