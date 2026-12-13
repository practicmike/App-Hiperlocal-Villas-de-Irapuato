import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";

/**
 * Aviso de privacidad y Términos y condiciones.
 * Siempre accesibles (con o sin cuenta, aunque el sitio no esté configurado).
 * Mike llena aquí los datos pendientes; mientras estén en null, el texto no los muestra.
 */
const LEGAL = {
  responsable: "Miguel Ángel Del Campo (Mike)",
  /** Domicilio para oír y recibir notificaciones. Pendiente. */
  domicilio: null as string | null,
  /** Correo exclusivo de privacidad. Pendiente: mientras, se atiende por WhatsApp. */
  correo: null as string | null,
  actualizado: "12 de diciembre de 2026",
  /** WhatsApp de OrbiTú, para cuando no hay correo de privacidad. */
  whatsapp: "529841461524",
};

const contacto = LEGAL.correo ? (
  <a href={`mailto:${LEGAL.correo}`} className="font-bold text-primary underline underline-offset-4">
    {LEGAL.correo}
  </a>
) : (
  <>
    Mike por{" "}
    <a
      href={`https://wa.me/${LEGAL.whatsapp}`}
      target="_blank"
      rel="noopener noreferrer"
      className="font-bold text-primary underline underline-offset-4"
    >
      WhatsApp
    </a>
  </>
);

function LegalShell({ active, title, children }: { active: "privacidad" | "terminos"; title: string; children: React.ReactNode }) {
  const back = () => {
    if (window.history.length > 1) window.history.back();
    else window.location.assign("/");
  };
  return (
    <div className="relative h-full overflow-x-hidden overflow-y-auto">
      <div className="sky" aria-hidden />
      <main className="pb-safe relative mx-auto max-w-2xl px-6 py-8">
        <button onClick={back} className="mb-6 flex items-center gap-2 text-sm font-bold text-muted hover:text-ink">
          <ArrowLeft size={18} /> Volver
        </button>
        <p className="mb-2 text-sm font-bold uppercase tracking-wide text-primary">OrbiTú Villas</p>
        <h1 className="mb-2 text-3xl font-black leading-tight">{title}</h1>
        <p className="mb-6 text-xs text-muted">Última actualización: {LEGAL.actualizado}</p>
        <nav className="mb-8 flex gap-2" aria-label="Documentos legales">
          <Link
            href="/privacidad"
            className={`rounded-full border px-4 py-1.5 text-sm font-bold ${active === "privacidad" ? "border-primary bg-primary text-space" : "border-white/15 text-muted"}`}
          >
            Privacidad
          </Link>
          <Link
            href="/terminos"
            className={`rounded-full border px-4 py-1.5 text-sm font-bold ${active === "terminos" ? "border-primary bg-primary text-space" : "border-white/15 text-muted"}`}
          >
            Términos
          </Link>
        </nav>
        <div className="legal space-y-4 text-[15px] leading-relaxed text-ink/90">{children}</div>
      </main>
    </div>
  );
}

const H2 = ({ children }: { children: React.ReactNode }) => <h2 className="!mt-8 text-xl font-black text-ink">{children}</h2>;
const H3 = ({ children }: { children: React.ReactNode }) => <h3 className="!mt-5 font-black text-ink">{children}</h3>;
const UL = ({ children }: { children: React.ReactNode }) => <ul className="list-disc space-y-1.5 pl-5">{children}</ul>;

export function PrivacyPage() {
  return (
    <LegalShell active="privacidad" title="Aviso de privacidad">
      <p>
        En OrbiTú cuidamos tus datos como cuidaríamos los de un vecino. Aquí te contamos, sin letras chiquitas, qué datos usamos,
        para qué y cómo puedes pedir que los cambiemos o los borremos.
      </p>

      <H2>Quién cuida tus datos</H2>
      <p>
        El responsable de tus datos es {LEGAL.responsable}, persona física que opera OrbiTú
        {LEGAL.domicilio ? <>, con domicilio en {LEGAL.domicilio}</> : <>, en Irapuato, Guanajuato</>}. Para cualquier tema de
        privacidad escríbele a {contacto}.
      </p>

      <H2>Qué datos usamos</H2>
      <H3>Si entras como vecino</H3>
      <UL>
        <li>Tu nombre o cómo quieres que te llamemos</li>
        <li>Tu número de WhatsApp</li>
        <li>Tu privada o sección de Villas, solo para confirmar que eres vecino</li>
        <li>Lo que buscas, lo que guardas y los lugares que visitas dentro de OrbiTú</li>
        <li>
          Tu ubicación mientras usas el Radar, para mostrarte qué tienes cerca. Vive solo en tu celular: nunca se manda ni se
          guarda en nuestros servidores.
        </li>
      </UL>
      <H3>Si registras un negocio o servicio</H3>
      <UL>
        <li>Nombre del negocio y de quien lo atiende</li>
        <li>WhatsApp, horarios, fotos, catálogo, servicio a domicilio y ubicación</li>
        <li>La descripción que tú escribes</li>
      </UL>
      <H3>Si buscas ser vecino de Villas</H3>
      <UL>
        <li>Tu nombre y WhatsApp</li>
        <li>Lo que nos cuentas de lo que buscas: tipo de lugar, si es para comprar o rentar y tu presupuesto aproximado</li>
      </UL>
      <p>
        <b>Datos sensibles:</b> no te pedimos datos sensibles, como salud, religión u opiniones políticas. Te pedimos no escribirlos
        en tus búsquedas ni en tus descripciones.
      </p>

      <H2>Para qué los usamos</H2>
      <H3>Lo necesario para que OrbiTú funcione</H3>
      <UL>
        <li>Crear tu cuenta y confirmar que eres vecino de Villas</li>
        <li>Mostrarte negocios, servicios y lugares que hacen match con lo que buscas</li>
        <li>Conectarte por WhatsApp con el negocio que elijas y mandarle tu pedido</li>
        <li>Avisarte dentro de la plataforma de cortes de agua, calles cerradas y otros avisos de la comunidad</li>
        <li>Darte soporte cuando le escribes a Mike</li>
        <li>Si buscas casa, terreno o local: encontrar las opciones que mejor te quedan</li>
      </UL>
      <H3>Lo extra, que puedes rechazar</H3>
      <UL>
        <li>
          Juntar las búsquedas de todos, sin nombres, para saber qué falta en Villas y qué busca la gente. Solo se comparte en
          números generales, por ejemplo: «14 personas buscaron tamales este mes».
        </li>
        <li>Medir el impacto de OrbiTú en negocios y vecinos, siempre en totales y nunca con tu nombre</li>
      </UL>
      <p>Si no quieres que usemos tus datos para lo extra, escríbele a {contacto}. Eso no te quita nada de OrbiTú.</p>

      <H2>Quién más los ve</H2>
      <p>
        <b>Proveedores que nos ayudan a operar.</b> Usan tus datos solo para darnos su servicio, y algunos tienen servidores fuera
        de México:
      </p>
      <UL>
        <li>OpenAI, para la IA que refina descripciones y te ayuda a buscar</li>
        <li>Vercel, donde vive la plataforma</li>
        <li>Neon, donde se guarda la información</li>
      </UL>
      <p>
        <b>Inmobiliarias aliadas.</b> Solo si buscas ser vecino de Villas y das tu permiso en ese momento, le pasamos tu nombre, tu
        WhatsApp y lo que buscas a la inmobiliaria acreditada que tiene la propiedad. Ella te atiende y cierra la operación.
      </p>
      <p>
        <b>WhatsApp.</b> Cuando tocas un botón de WhatsApp, sales de OrbiTú. Esa conversación la cuida Meta con su propio aviso de
        privacidad.
      </p>
      <p>
        <b>Nunca vendemos tus datos.</b>
      </p>

      <H2>Tus derechos</H2>
      <p>
        Puedes pedir en cualquier momento ver tus datos, corregirlos, borrarlos u oponerte a que los usemos (derechos ARCO).
        También puedes retirar tu permiso.
      </p>
      <UL>
        <li>
          <b>Cómo:</b> escríbele a {contacto} desde el WhatsApp con el que te registraste, diciendo qué necesitas.
        </li>
        <li>
          <b>Tiempos:</b> te respondemos en máximo 20 días hábiles. Si procede, lo hacemos en los 15 días hábiles siguientes.
        </li>
        <li>
          <b>Costo:</b> es gratis.
        </li>
      </UL>
      <p>
        Si sientes que no atendimos bien tu solicitud, puedes acudir a la Secretaría Anticorrupción y Buen Gobierno, la autoridad
        que hoy protege los datos personales.
      </p>

      <H2>Cuánto tiempo los guardamos</H2>
      <p>
        Mientras tengas tu cuenta. Si pides borrarla, eliminamos tus datos en máximo 30 días. Solo quedan las búsquedas sin nombre
        que ya forman parte de los totales.
      </p>

      <H2>Menores de edad</H2>
      <p>OrbiTú es para mayores de 18 años.</p>

      <H2>Si cambiamos este aviso</H2>
      <p>Te avisamos dentro de OrbiTú y actualizamos la fecha de arriba.</p>
    </LegalShell>
  );
}

export function TermsPage() {
  return (
    <LegalShell active="terminos" title="Términos y condiciones">
      <p>OrbiTú es un punto de encuentro entre vecinos y negocios de Villas. Al usarlo aceptas estas reglas. Son pocas y claras.</p>

      <H2>Qué es OrbiTú</H2>
      <p>
        OrbiTú es una plataforma gratuita que opera {LEGAL.responsable}. Sirve para encontrar negocios, servicios y lugares de
        Villas de Irapuato y para conectarte con ellos.
      </p>
      <p>
        <b>OrbiTú conecta, no vende.</b> No es tienda, restaurante, repartidor ni inmobiliaria.
      </p>

      <H2>Quién puede usarlo</H2>
      <UL>
        <li>
          <b>Vecinos:</b> personas mayores de 18 años que viven en Villas. Mike confirma que eres vecino antes de darte acceso.
        </li>
        <li>
          <b>Negocios y servicios:</b> negocios de Villas, negocios de vecinos de Villas aunque estén fuera, y oficios que trabajan
          exclusivamente en Villas.
        </li>
        <li>
          <b>Visitantes:</b> pueden explorar sin cuenta, pero no ven los contactos.
        </li>
      </UL>

      <H2>Pedidos y compras</H2>
      <UL>
        <li>
          <b>El negocio es quien vende.</b> Define sus precios, su catálogo, sus horarios y si entrega a domicilio.
        </li>
        <li>
          <b>OrbiTú no cobra tus pedidos.</b> Tampoco cobra comisión por pedido. Le pagas directo al negocio, de la forma que
          acuerden.
        </li>
        <li>
          <b>El negocio responde.</b> Calidad, cantidades, entregas, cambios, devoluciones, facturas y permisos son responsabilidad
          del negocio que te vende.
        </li>
        <li>
          <b>La información la escribe el negocio.</b> Si un precio o un horario no coincide, lo que vale es lo que te diga el
          negocio.
        </li>
        <li>
          <b>Lo patrocinado se marca.</b> Si un negocio paga por destacarse, lo verás señalado. Pagar nunca cambia lo que
          recomiendan los vecinos.
        </li>
      </UL>

      <H2>Entregas a domicilio</H2>
      <p>
        Cada negocio decide cómo entrega: con su gente, con un repartidor de su confianza o para que pases por tu pedido. OrbiTú no
        contrata, no asigna y no paga repartidores.
      </p>

      <H2>Avisos de la comunidad</H2>
      <p>
        Los avisos (cortes de agua, calles cerradas, apagones) los publica Mike o se publican solos cuando varios vecinos reportan
        lo mismo. Estos últimos pueden no estar confirmados.
      </p>

      <H2>«Te lo paso» y regalos</H2>
      <p>Los regalos y beneficios de «Te lo paso» los ofrece y los cumple cada negocio. OrbiTú solo muestra la invitación.</p>

      <H2>Bienes raíces</H2>
      <UL>
        <li>
          <b>OrbiTú no es inmobiliaria.</b> Te ayuda a encontrar casas, terrenos y locales en Villas que hagan match con lo que
          buscas.
        </li>
        <li>
          <b>La operación la cierra una inmobiliaria acreditada.</b> Con tu permiso, OrbiTú te presenta con ella. La inmobiliaria te
          atiende, verifica la propiedad y la documentación, y cierra la operación contigo.
        </li>
        <li>
          <b>Así se sostiene OrbiTú.</b> Cuando una operación se concreta, la inmobiliaria aliada le paga a OrbiTú una cuota por
          haberte presentado. A ti no te cuesta nada extra.
        </li>
        <li>
          <b>Verifica siempre.</b> Antes de dar cualquier anticipo, revisa la documentación con la inmobiliaria o tu notario.
        </li>
      </UL>

      <H2>Lo que publicas</H2>
      <UL>
        <li>Lo que escribes y las fotos que subes deben ser tuyos o debes tener permiso para usarlos.</li>
        <li>Nos das permiso de mostrarlos dentro de OrbiTú y en los links que se comparten de tu negocio.</li>
        <li>«Refinar con IA» te propone textos. Revísalos antes de publicar: tú eres responsable de lo que dice tu descripción.</li>
        <li>Las quejas que mandas son privadas: solo le llegan a Mike y no se publican.</li>
      </UL>

      <H2>Reglas de convivencia</H2>
      <p>
        No se vale publicar información falsa, ofender, discriminar, mandar spam ni ofrecer productos o servicios ilegales. Mike
        puede ocultar contenido o suspender cuentas que rompan estas reglas.
      </p>

      <H2>Lo que OrbiTú no puede garantizar</H2>
      <p>
        OrbiTú se ofrece gratis y como está. Hacemos lo posible para que funcione bien, pero puede haber fallas o pausas. OrbiTú no
        responde por lo que vendan, entreguen o cobren los negocios, ni por los acuerdos entre vecinos.
      </p>

      <H2>Marca</H2>
      <p>El nombre OrbiTú, su logo y su diseño pertenecen a Mike. No se pueden usar sin permiso.</p>

      <H2>Cambios a estas reglas</H2>
      <p>Si cambiamos algo te avisamos dentro de OrbiTú. Si sigues usándolo, aceptas la versión nueva.</p>

      <H2>Ley que aplica</H2>
      <p>
        Aplican las leyes de México. Cualquier diferencia se resuelve ante los tribunales de Irapuato, Guanajuato, sin afectar tus
        derechos como consumidor ante la Profeco.
      </p>

      <p className="!mt-8">¿Dudas? Escríbele a {contacto}.</p>
    </LegalShell>
  );
}

/** Línea corta para los formularios de alta. */
export function LegalConsent({ action = "enviar" }: { action?: string }) {
  return (
    <p className="text-center text-xs text-muted">
      Al {action} aceptas los{" "}
      <Link href="/terminos" className="underline underline-offset-2">
        Términos
      </Link>{" "}
      y el{" "}
      <Link href="/privacidad" className="underline underline-offset-2">
        Aviso de privacidad
      </Link>
      .
    </p>
  );
}

/** Enlaces discretos para pies de página. */
export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <p className={`text-center text-xs text-muted ${className}`}>
      <Link href="/privacidad" className="underline underline-offset-2">
        Privacidad
      </Link>
      {" · "}
      <Link href="/terminos" className="underline underline-offset-2">
        Términos
      </Link>
    </p>
  );
}
